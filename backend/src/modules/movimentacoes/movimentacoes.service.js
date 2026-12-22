import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { today } from '../../utils/dates.js';
import { assertCategoriaValida } from '../categorias/categorias.service.js';
import { assertContaAtiva } from '../contas/contas.service.js';

export const DIAS_ALERTA_VENCIMENTO = 5;

// $1 = usuario, $2 = data de referência ("hoje" do servidor)
export const SELECT_MOV = `
  SELECT m.id, m.tipo, m.descricao, m.valor, m.data, m.data_efetivacao, m.status, m.observacoes,
         m.categoria_id, cat.nome AS categoria_nome, cat.cor AS categoria_cor,
         m.conta_id, c.nome AS conta_nome,
         (m.tipo = 'despesa' AND m.status = 'pendente' AND m.data < $2::date) AS vencida,
         (m.tipo = 'despesa' AND m.status = 'pendente'
            AND m.data BETWEEN $2::date AND $2::date + ${DIAS_ALERTA_VENCIMENTO}) AS vence_em_breve,
         m.conta_fixa_id, m.parcela_numero,
         (cf.id IS NOT NULL AND cf.encerrada_em IS NULL) AS conta_fixa_ativa,
         m.criado_em, m.atualizado_em
    FROM movimentacoes m
    JOIN categorias cat ON cat.id = m.categoria_id
    JOIN contas c ON c.id = m.conta_id
    LEFT JOIN contas_fixas cf ON cf.id = m.conta_fixa_id`;

export async function listar(usuarioId, f) {
  const params = [usuarioId, today()];
  const where = ['m.usuario_id = $1'];
  const add = (sql, value) => { params.push(value); where.push(sql.replace('?', `$${params.length}`)); };

  if (f.tipo) add('m.tipo = ?', f.tipo);
  if (f.status === 'vencida') where.push(`m.status = 'pendente' AND m.data < $2::date`);
  else if (f.status) add('m.status = ?', f.status);
  if (f.categoriaId) add('m.categoria_id = ?', f.categoriaId);
  if (f.contaId) add('m.conta_id = ?', f.contaId);
  if (f.inicio) add('m.data >= ?', f.inicio);
  if (f.fim) add('m.data <= ?', f.fim);
  if (f.busca) add(`m.descricao ILIKE ?`, `%${f.busca.replace(/[%_\\]/g, '\\$&')}%`);

  params.push(f.limite, (f.pagina - 1) * f.limite);
  const rows = await db.query(
    `SELECT x.*, count(*) OVER() AS total_itens, COALESCE(sum(x.valor) OVER(), 0) AS soma_valor,
            COALESCE(sum(CASE WHEN x.tipo = 'receita' THEN x.valor ELSE -x.valor END) OVER(), 0) AS resultado
       FROM (${SELECT_MOV} WHERE ${where.join(' AND ')}) x
      ORDER BY x.data DESC, x.criado_em DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );

  // Quando a página está vazia, as agregações de janela não retornam: consulta a contagem à parte.
  let total = rows[0]?.total_itens ?? 0;
  let soma = rows[0]?.soma_valor ?? '0';
  let resultado = rows[0]?.resultado ?? '0';
  if (!rows.length && f.pagina > 1) {
    const [agg] = await db.query(
      `SELECT count(*) AS total, COALESCE(sum(m.valor), 0) AS soma,
              COALESCE(sum(CASE WHEN m.tipo = 'receita' THEN m.valor ELSE -m.valor END), 0) AS resultado
         FROM movimentacoes m
        WHERE ${where.join(' AND ')} AND $2::date IS NOT NULL`,
      params.slice(0, -2),
    );
    total = agg.total;
    soma = agg.soma;
    resultado = agg.resultado;
  }

  return {
    itens: rows.map(({ total_itens: _t, soma_valor: _s, resultado: _r, ...m }) => m),
    total: Number(total),
    somaValor: soma,
    resultado, // receitas - despesas
    pagina: f.pagina,
    limite: f.limite,
  };
}

async function obterCom(q, usuarioId, id) {
  const [mov] = await q.query(`${SELECT_MOV} WHERE m.usuario_id = $1 AND m.id = $3`, [usuarioId, today(), id]);
  if (!mov) throw AppError.notFound('Movimentação não encontrada.');
  return mov;
}

export const obter = (usuarioId, id) => obterCom(db, usuarioId, id);

async function lockOwned(tx, usuarioId, id) {
  const [row] = await tx.query(
    'SELECT * FROM movimentacoes WHERE id = $1 AND usuario_id = $2 FOR UPDATE',
    [id, usuarioId],
  );
  if (!row) throw AppError.notFound('Movimentação não encontrada.');
  return row;
}

export async function criar(usuarioId, d) {
  return db.tx(async (tx) => {
    await assertContaAtiva(tx, usuarioId, d.contaId);
    await assertCategoriaValida(tx, usuarioId, d.categoriaId, d.tipo);
    const [row] = await tx.query(
      `INSERT INTO movimentacoes
         (usuario_id, tipo, descricao, valor, categoria_id, conta_id, data, data_efetivacao, status, observacoes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [usuarioId, d.tipo, d.descricao, d.valor, d.categoriaId, d.contaId, d.data, d.dataEfetivacao, d.status, d.observacoes],
    );
    await audit(tx, { usuarioId, entidade: 'movimentacao', entidadeId: row.id, acao: 'criar', depois: row });
    return obterCom(tx, usuarioId, row.id);
  });
}

export async function atualizar(usuarioId, id, d) {
  return db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    // Só exige conta/categoria ativas quando forem alteradas (preserva lançamentos antigos).
    if (d.contaId !== antes.conta_id) await assertContaAtiva(tx, usuarioId, d.contaId);
    await assertCategoriaValida(tx, usuarioId, d.categoriaId, antes.tipo, {
      exigirAtiva: d.categoriaId !== antes.categoria_id,
    });
    const [depois] = await tx.query(
      `UPDATE movimentacoes
          SET descricao = $3, valor = $4, categoria_id = $5, conta_id = $6, data = $7,
              data_efetivacao = $8, status = $9, observacoes = $10
        WHERE id = $1 AND usuario_id = $2 RETURNING *`,
      [id, usuarioId, d.descricao, d.valor, d.categoriaId, d.contaId, d.data, d.dataEfetivacao, d.status, d.observacoes],
    );
    await audit(tx, { usuarioId, entidade: 'movimentacao', entidadeId: id, acao: 'alterar', antes, depois });
    return obterCom(tx, usuarioId, id);
  });
}

/** Ação rápida: marcar como paga/recebida ou voltar para pendente. */
export async function alterarStatus(usuarioId, id, { status, dataEfetivacao }) {
  return db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    const efetivacao = status === 'efetivada' ? (dataEfetivacao ?? today()) : null;
    const [depois] = await tx.query(
      `UPDATE movimentacoes SET status = $3, data_efetivacao = $4
        WHERE id = $1 AND usuario_id = $2 RETURNING *`,
      [id, usuarioId, status, efetivacao],
    );
    await audit(tx, { usuarioId, entidade: 'movimentacao', entidadeId: id, acao: 'alterar', antes, depois });
    return obterCom(tx, usuarioId, id);
  });
}

/** RN12: como o saldo é calculado, a exclusão reflete imediatamente em saldos e indicadores. */
export async function excluir(usuarioId, id) {
  await db.tx(async (tx) => {
    const antes = await lockOwned(tx, usuarioId, id);
    // Remover uma parcela avulsa deixaria a contagem da conta fixa incompleta para sempre.
    if (antes.conta_fixa_id) {
      const [fixa] = await tx.query('SELECT encerrada_em FROM contas_fixas WHERE id = $1', [antes.conta_fixa_id]);
      if (!fixa.encerrada_em) {
        throw AppError.conflict('Este lançamento faz parte de uma conta fixa. Para cancelar os próximos, encerre a conta fixa.');
      }
    }
    await tx.query('DELETE FROM movimentacoes WHERE id = $1 AND usuario_id = $2', [id, usuarioId]);
    await audit(tx, { usuarioId, entidade: 'movimentacao', entidadeId: id, acao: 'excluir', antes });
  });
}
