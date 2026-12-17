import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { audit } from '../../utils/audit.js';
import { assertContaAtiva } from '../contas/contas.service.js';

const SELECT = `
  SELECT t.id, t.valor, t.data, t.descricao, t.criado_em,
         t.conta_origem_id, o.nome AS conta_origem_nome,
         t.conta_destino_id, d.nome AS conta_destino_nome
    FROM transferencias t
    JOIN contas o ON o.id = t.conta_origem_id
    JOIN contas d ON d.id = t.conta_destino_id`;

export async function listar(usuarioId, f) {
  const params = [usuarioId];
  const where = ['t.usuario_id = $1'];
  const add = (sql, v) => { params.push(v); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (f.contaId) add('(t.conta_origem_id = ? OR t.conta_destino_id = ?)', f.contaId);
  if (f.inicio) add('t.data >= ?', f.inicio);
  if (f.fim) add('t.data <= ?', f.fim);
  params.push(f.limite, (f.pagina - 1) * f.limite);

  const rows = await db.query(
    `SELECT x.*, count(*) OVER() AS total_itens FROM (${SELECT} WHERE ${where.join(' AND ')}) x
      ORDER BY x.data DESC, x.criado_em DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return {
    itens: rows.map(({ total_itens: _t, ...t }) => t),
    total: Number(rows[0]?.total_itens ?? 0),
    pagina: f.pagina,
    limite: f.limite,
  };
}

/** RF07.3 / RN07 / RN11: débito e crédito registrados atomicamente em uma única transação. */
export async function criar(usuarioId, d) {
  return db.tx(async (tx) => {
    await assertContaAtiva(tx, usuarioId, d.contaOrigemId, 'Conta de origem');
    await assertContaAtiva(tx, usuarioId, d.contaDestinoId, 'Conta de destino');
    const [row] = await tx.query(
      `INSERT INTO transferencias (usuario_id, conta_origem_id, conta_destino_id, valor, data, descricao)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [usuarioId, d.contaOrigemId, d.contaDestinoId, d.valor, d.data, d.descricao],
    );
    await audit(tx, { usuarioId, entidade: 'transferencia', entidadeId: row.id, acao: 'criar', depois: row });
    const [result] = await tx.query(`${SELECT} WHERE t.id = $1`, [row.id]);
    return result;
  });
}

export async function excluir(usuarioId, id) {
  await db.tx(async (tx) => {
    const [antes] = await tx.query(
      'DELETE FROM transferencias WHERE id = $1 AND usuario_id = $2 RETURNING *',
      [id, usuarioId],
    );
    if (!antes) throw AppError.notFound('Transferência não encontrada.');
    await audit(tx, { usuarioId, entidade: 'transferencia', entidadeId: id, acao: 'excluir', antes });
  });
}
