import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { today } from '../../utils/dates.js';
import { DIAS_ALERTA_VENCIMENTO } from '../movimentacoes/movimentacoes.service.js';
import { LIMITE_ALERTA } from '../orcamentos/orcamentos.service.js';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmt = (v) => brl.format(Number(v));
const brDate = (d) => d.split('-').reverse().join('/');

/** Calcula os alertas a partir do estado financeiro atual (RF04.7, RF08.5, RF11). */
async function calcularAlertas(usuarioId) {
  const hoje = today();
  const mesAtual = `${hoje.slice(0, 7)}-01`;

  const [despesas, orcamentos, metas] = await Promise.all([
    db.query(
      `SELECT id, descricao, valor, data FROM movimentacoes
        WHERE usuario_id = $1 AND tipo = 'despesa' AND status = 'pendente'
          AND data <= $2::date + ${DIAS_ALERTA_VENCIMENTO}
        ORDER BY data LIMIT 50`,
      [usuarioId, hoje],
    ),
    db.query(
      `SELECT o.id, cat.nome, o.valor_limite,
              COALESCE(SUM(m.valor), 0) AS utilizado
         FROM orcamentos o
         JOIN categorias cat ON cat.id = o.categoria_id
         LEFT JOIN movimentacoes m
                ON m.usuario_id = o.usuario_id AND m.tipo = 'despesa' AND m.categoria_id = o.categoria_id
               AND m.data >= o.mes AND m.data < o.mes + interval '1 month'
        WHERE o.usuario_id = $1 AND o.mes = $2
        GROUP BY o.id, cat.nome, o.valor_limite
       HAVING COALESCE(SUM(m.valor), 0) * 100 >= o.valor_limite * ${LIMITE_ALERTA}`,
      [usuarioId, mesAtual],
    ),
    db.query(
      `SELECT id, nome, valor_alvo, valor_acumulado, data_prevista,
              round(valor_acumulado * 100 / valor_alvo, 0) AS pct
         FROM metas WHERE usuario_id = $1`,
      [usuarioId],
    ),
  ]);

  const alertas = [];

  for (const d of despesas) {
    const vencida = d.data < hoje;
    alertas.push({
      chave: `${vencida ? 'vencida' : 'vencendo'}:${d.id}`,
      tipo: vencida ? 'despesa_vencida' : 'despesa_vencendo',
      nivel: vencida ? 'critico' : 'aviso',
      titulo: vencida ? 'Despesa vencida' : (d.data === hoje ? 'Despesa vence hoje' : 'Despesa próxima do vencimento'),
      mensagem: `${d.descricao} — ${fmt(d.valor)} — vencimento em ${brDate(d.data)}`,
      link: '/despesas',
    });
  }

  for (const o of orcamentos) {
    const excedido = Number(o.utilizado) >= Number(o.valor_limite);
    const pct = Math.round((Number(o.utilizado) * 100) / Number(o.valor_limite));
    alertas.push({
      chave: `orcamento_${excedido ? 'excedido' : 'alerta'}:${o.id}`,
      tipo: 'orcamento',
      nivel: excedido ? 'critico' : 'aviso',
      titulo: excedido ? 'Orçamento atingido' : 'Orçamento próximo do limite',
      mensagem: `${o.nome}: ${fmt(o.utilizado)} de ${fmt(o.valor_limite)} (${pct}%)`,
      link: '/orcamentos',
    });
  }

  for (const m of metas) {
    const pct = Number(m.pct);
    if (pct >= 100) {
      alertas.push({
        chave: `meta_concluida:${m.id}`, tipo: 'meta', nivel: 'info',
        titulo: 'Meta concluída! 🎉', mensagem: `Você atingiu a meta "${m.nome}" (${fmt(m.valor_alvo)}).`, link: '/metas',
      });
    } else if (m.data_prevista && m.data_prevista < hoje) {
      alertas.push({
        chave: `meta_atrasada:${m.id}`, tipo: 'meta', nivel: 'aviso',
        titulo: 'Prazo da meta encerrado', mensagem: `"${m.nome}" está em ${pct}% e o prazo era ${brDate(m.data_prevista)}.`, link: '/metas',
      });
    } else if (pct >= 50) {
      const marco = pct >= 75 ? 75 : 50;
      alertas.push({
        chave: `meta_${marco}:${m.id}`, tipo: 'meta', nivel: 'info',
        titulo: `Meta com ${marco}% concluídos`, mensagem: `"${m.nome}": ${fmt(m.valor_acumulado)} de ${fmt(m.valor_alvo)}.`, link: '/metas',
      });
    }
  }
  return alertas;
}

/**
 * Sincroniza a tabela de notificações com os alertas atuais:
 * insere novos, atualiza textos (mantendo "lida") e remove os já resolvidos.
 */
async function sincronizar(usuarioId) {
  const alertas = await calcularAlertas(usuarioId);
  const col = (k) => alertas.map((a) => a[k]);
  await db.tx(async (tx) => {
    await tx.query(
      'DELETE FROM notificacoes WHERE usuario_id = $1 AND NOT (chave = ANY($2::text[]))',
      [usuarioId, col('chave')],
    );
    if (!alertas.length) return;
    await tx.query(
      `INSERT INTO notificacoes (usuario_id, chave, tipo, nivel, titulo, mensagem, link)
       SELECT $1::uuid, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
       ON CONFLICT (usuario_id, chave) DO UPDATE
         SET titulo = EXCLUDED.titulo, mensagem = EXCLUDED.mensagem, nivel = EXCLUDED.nivel`,
      [usuarioId, col('chave'), col('tipo'), col('nivel'), col('titulo'), col('mensagem'), col('link')],
    );
  });
}

export async function listar(usuarioId) {
  await sincronizar(usuarioId);
  const itens = await db.query(
    `SELECT id, tipo, nivel, titulo, mensagem, link, lida, criado_em FROM notificacoes
      WHERE usuario_id = $1
      ORDER BY lida, CASE nivel WHEN 'critico' THEN 0 WHEN 'aviso' THEN 1 ELSE 2 END, criado_em DESC`,
    [usuarioId],
  );
  return { itens, naoLidas: itens.filter((n) => !n.lida).length };
}

export async function marcarLida(usuarioId, id) {
  const [row] = await db.query(
    'UPDATE notificacoes SET lida = true WHERE id = $1 AND usuario_id = $2 RETURNING id',
    [id, usuarioId],
  );
  if (!row) throw AppError.notFound('Notificação não encontrada.');
}

export async function marcarTodasLidas(usuarioId) {
  await db.query('UPDATE notificacoes SET lida = true WHERE usuario_id = $1 AND NOT lida', [usuarioId]);
}
