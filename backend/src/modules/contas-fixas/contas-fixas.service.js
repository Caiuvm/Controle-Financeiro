import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { today } from '../../utils/dates.js';
import { assertCategoriaValida } from '../categorias/categorias.service.js';
import { assertContaAtiva } from '../contas/contas.service.js';

/** Contas fixas com progresso e parcelas. Sem `id`, devolve todas as do usuário. */
async function buscar(q, usuarioId, id = null) {
  const fixas = await q.query(
    `SELECT f.id, f.tipo, f.nome, f.valor, f.total_parcelas, f.parcelas_anteriores, f.primeiro_vencimento, f.dia_vencimento, f.encerrada_em,
            f.categoria_id, cat.nome AS categoria_nome, cat.cor AS categoria_cor,
            f.conta_id, c.nome AS conta_nome,
            f.parcelas_anteriores + p.pagas AS parcelas_pagas,
            f.parcelas_anteriores * f.valor_inicial + p.valor_pago AS valor_pago,
            p.valor_restante,
            CASE WHEN f.encerrada_em IS NOT NULL THEN 'encerrada'
                 WHEN f.parcelas_anteriores + p.pagas >= f.total_parcelas THEN 'concluida'
                 ELSE 'ativa' END AS situacao
       FROM contas_fixas f
       JOIN categorias cat ON cat.id = f.categoria_id
       JOIN contas c ON c.id = f.conta_id
       CROSS JOIN LATERAL (
         SELECT (count(*) FILTER (WHERE m.status = 'efetivada'))::int AS pagas,
                COALESCE(SUM(m.valor) FILTER (WHERE m.status = 'efetivada'), 0) AS valor_pago,
                COALESCE(SUM(m.valor) FILTER (WHERE m.status = 'pendente'), 0) AS valor_restante
           FROM movimentacoes m WHERE m.conta_fixa_id = f.id
       ) p
      WHERE f.usuario_id = $1 AND ($2::uuid IS NULL OR f.id = $2)
      ORDER BY f.nome, f.criado_em`,
    [usuarioId, id],
  );
  const parcelas = await q.query(
    `SELECT id, conta_fixa_id, parcela_numero AS numero, valor, data, data_efetivacao, status,
            (status = 'pendente' AND data < $3::date) AS vencida
       FROM movimentacoes
      WHERE usuario_id = $1 AND conta_fixa_id IS NOT NULL AND ($2::uuid IS NULL OR conta_fixa_id = $2)
      ORDER BY conta_fixa_id, parcela_numero`,
    [usuarioId, id, today()],
  );
  const porFixa = Map.groupBy(parcelas, (p) => p.conta_fixa_id);
  return fixas.map((f) => ({
    ...f,
    parcelas: (porFixa.get(f.id) ?? []).map(({ conta_fixa_id: _id, ...p }) => p),
  }));
}

async function obterCom(q, usuarioId, id) {
  const [fixa] = await buscar(q, usuarioId, id);
  if (!fixa) throw AppError.notFound('Conta fixa não encontrada.');
  return fixa;
}

export const listar = (usuarioId) => buscar(db, usuarioId);
export const obter = (usuarioId, id) => obterCom(db, usuarioId, id);

async function lockOwned(tx, usuarioId, id) {
  const [row] = await tx.query('SELECT * FROM contas_fixas WHERE id = $1 AND usuario_id = $2 FOR UPDATE', [id, usuarioId]);
  if (!row) throw AppError.notFound('Conta fixa não encontrada.');
  return row;
}

/** Contas sem prazo mantêm sempre pelo menos estes meses de parcelas à frente. */
export const MESES_A_FRENTE = 12;

/** SQL: vencimento da parcela `n`. Nos meses curtos o dia 31 cai no último dia e depois volta: 31/01 -> 28/02 -> 31/03. */
const vencimentoSql = (n) => {
  const mes = `(date_trunc('month', f.primeiro_vencimento) + make_interval(months => ${n} - f.parcelas_anteriores - 1))`;
  return `LEAST(${mes} + make_interval(days => f.dia_vencimento - 1), ${mes} + interval '1 month - 1 day')::date`;
};
const descricaoSql = (n) => `f.nome || COALESCE(' (' || ${n} || '/' || f.total_parcelas || ')', '')`;

/**
 * Cria as movimentações pendentes que ainda faltam: todas, se há prazo; até MESES_A_FRENTE
 * meses depois de `hoje`, se não há. Sem `id`, processa todas as contas fixas ativas.
 */
async function gerarParcelas(q, { id = null, hoje = today() } = {}) {
  const criadas = await q.query(
    `INSERT INTO movimentacoes
       (usuario_id, tipo, descricao, valor, categoria_id, conta_id, data, status, conta_fixa_id, parcela_numero)
     SELECT f.usuario_id, f.tipo, ${descricaoSql('n')}, f.valor,
            f.categoria_id, f.conta_id,
            ${vencimentoSql('n')},
            'pendente', f.id, n
       FROM contas_fixas f
       CROSS JOIN LATERAL (
         SELECT COALESCE(MAX(m.parcela_numero), f.parcelas_anteriores) AS ultima
           FROM movimentacoes m WHERE m.conta_fixa_id = f.id
       ) p
       CROSS JOIN LATERAL generate_series(p.ultima + 1, COALESCE(f.total_parcelas, GREATEST(${MESES_A_FRENTE},
         (EXTRACT(YEAR FROM $2::date) - EXTRACT(YEAR FROM f.primeiro_vencimento)) * 12
         + EXTRACT(MONTH FROM $2::date) - EXTRACT(MONTH FROM f.primeiro_vencimento) + ${MESES_A_FRENTE})::int)) AS n
      WHERE f.encerrada_em IS NULL AND ($1::uuid IS NULL OR f.id = $1)
     ON CONFLICT (conta_fixa_id, parcela_numero) DO NOTHING
     RETURNING id`,
    [id, hoje],
  );
  return criadas.length;
}

/** Rotina periódica (server.js): acrescenta os próximos meses das contas sem prazo. */
export const gerarParcelasFuturas = (hoje) => gerarParcelas(db, { hoje });

/** Cria a conta fixa e, na mesma transação, suas movimentações pendentes. */
export async function criar(usuarioId, d) {
  return db.tx(async (tx) => {
    await assertContaAtiva(tx, usuarioId, d.contaId);
    await assertCategoriaValida(tx, usuarioId, d.categoriaId, d.tipo);
    const [row] = await tx.query(
      `INSERT INTO contas_fixas
         (usuario_id, tipo, nome, valor, total_parcelas, parcelas_anteriores, primeiro_vencimento, categoria_id, conta_id,
          dia_vencimento, valor_inicial)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $4) RETURNING *`,
      [usuarioId, d.tipo, d.nome, d.valor, d.totalParcelas, d.parcelasAnteriores, d.primeiroVencimento, d.categoriaId, d.contaId,
        Number(d.primeiroVencimento.slice(8, 10))],
    );
    await gerarParcelas(tx, { id: row.id });
    await audit(tx, { usuarioId, entidade: 'conta_fixa', entidadeId: row.id, acao: 'criar', depois: row });
    return obterCom(tx, usuarioId, row.id);
  });
}

/**
 * As mudanças valem para os lançamentos pendentes de hoje em diante; pagos e atrasados não mudam.
 * Só os campos realmente alterados são propagados, preservando ajustes feitos em um mês específico.
 */
export async function atualizar(usuarioId, id, d) {
  return db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    if ((await obterCom(tx, usuarioId, id)).situacao !== 'ativa') {
      throw AppError.conflict('Só é possível editar contas fixas ativas.');
    }
    if ((d.totalParcelas === null) !== (antes.total_parcelas === null)) {
      throw AppError.badRequest('Não é possível trocar entre conta com e sem data para acabar. Encerre esta e cadastre outra.');
    }
    if (d.contaId !== antes.conta_id) await assertContaAtiva(tx, usuarioId, d.contaId);
    await assertCategoriaValida(tx, usuarioId, d.categoriaId, antes.tipo, {
      exigirAtiva: d.categoriaId !== antes.categoria_id,
    });

    const futuras = `m.conta_fixa_id = $1 AND m.status = 'pendente' AND m.data >= $2::date`;
    if (d.totalParcelas !== null) {
      const [{ minimo }] = await tx.query(
        `SELECT GREATEST(COALESCE(MAX(m.parcela_numero) FILTER (WHERE NOT (${futuras})), 0), $3::int + 1) AS minimo
           FROM movimentacoes m WHERE m.conta_fixa_id = $1`,
        [id, today(), antes.parcelas_anteriores],
      );
      if (d.totalParcelas < minimo) {
        throw AppError.badRequest(`O total de meses não pode ser menor que ${minimo}, por causa das parcelas já pagas ou atrasadas.`);
      }
    }

    const [depois] = await tx.query(
      `UPDATE contas_fixas
          SET nome = $2, valor = $3, total_parcelas = $4, dia_vencimento = $5, categoria_id = $6, conta_id = $7
        WHERE id = $1 RETURNING *`,
      [id, d.nome, d.valor, d.totalParcelas, d.diaVencimento, d.categoriaId, d.contaId],
    );
    const removidas = await tx.query(
      `DELETE FROM movimentacoes m WHERE ${futuras} AND m.parcela_numero > $3::int RETURNING *`,
      [id, today(), d.totalParcelas],
    );
    const mudou = (campo) => depois[campo] !== antes[campo];
    const alteracoes = [
      (mudou('nome') || mudou('total_parcelas')) && `descricao = ${descricaoSql('m.parcela_numero')}`,
      mudou('valor') && 'valor = f.valor',
      mudou('dia_vencimento') && `data = ${vencimentoSql('m.parcela_numero')}`,
      mudou('categoria_id') && 'categoria_id = f.categoria_id',
      mudou('conta_id') && 'conta_id = f.conta_id',
    ].filter(Boolean);
    if (alteracoes.length) {
      await tx.query(
        `UPDATE movimentacoes m SET ${alteracoes.join(', ')}
           FROM contas_fixas f WHERE f.id = m.conta_fixa_id AND ${futuras}`,
        [id, today()],
      );
    }
    await gerarParcelas(tx, { id });
    await audit(tx, {
      usuarioId, entidade: 'conta_fixa', entidadeId: id, acao: 'alterar',
      antes: { ...antes, parcelas_removidas: removidas }, depois,
    });
    return obterCom(tx, usuarioId, id);
  });
}

const removerPendentes = (tx, id) => tx.query(
  `DELETE FROM movimentacoes WHERE conta_fixa_id = $1 AND status = 'pendente' RETURNING *`,
  [id],
);

/** Encerra antes do prazo: remove as parcelas pendentes e preserva as pagas no histórico. */
export async function encerrar(usuarioId, id) {
  return db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    if (antes.encerrada_em) throw AppError.conflict('Esta conta fixa já está encerrada.');
    const removidas = await removerPendentes(tx, id);
    // Sem prazo, novas parcelas surgiriam com o tempo: encerrar faz sentido mesmo sem pendentes.
    if (!removidas.length && antes.total_parcelas !== null) {
      throw AppError.conflict('Todas as parcelas já foram concluídas.');
    }
    const [depois] = await tx.query(
      'UPDATE contas_fixas SET encerrada_em = $2 WHERE id = $1 RETURNING *',
      [id, today()],
    );
    await audit(tx, {
      usuarioId, entidade: 'conta_fixa', entidadeId: id, acao: 'alterar',
      antes: { ...antes, parcelas_removidas: removidas }, depois,
    });
    return obterCom(tx, usuarioId, id);
  });
}

/** Só é possível excluir sem parcelas pagas; com histórico, a conta fixa deve ser encerrada. */
export async function excluir(usuarioId, id) {
  await db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    const [uso] = await tx.query(
      `SELECT EXISTS (SELECT 1 FROM movimentacoes WHERE conta_fixa_id = $1 AND status = 'efetivada') AS tem_pagas`,
      [id],
    );
    if (uso.tem_pagas) {
      throw AppError.conflict('A conta fixa possui parcelas pagas ou recebidas e não pode ser excluída. Encerre-a para preservar o histórico.');
    }
    const removidas = await removerPendentes(tx, id);
    await tx.query('DELETE FROM contas_fixas WHERE id = $1', [id]);
    await audit(tx, {
      usuarioId, entidade: 'conta_fixa', entidadeId: id, acao: 'excluir',
      antes: { ...antes, parcelas_removidas: removidas },
    });
  });
}
