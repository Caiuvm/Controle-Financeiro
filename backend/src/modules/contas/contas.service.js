import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';

const SELECT_CONTA = `
  SELECT c.id, c.nome, c.tipo, c.saldo_inicial, c.data_abertura, c.descricao, c.ativa,
         s.saldo, c.criado_em
    FROM contas c
    JOIN vw_saldos_contas s ON s.conta_id = c.id`;

export function listar(usuarioId, { incluirInativas = false } = {}) {
  return db.query(
    `${SELECT_CONTA} WHERE c.usuario_id = $1 AND ($2 OR c.ativa) ORDER BY c.ativa DESC, c.nome`,
    [usuarioId, incluirInativas],
  );
}

export async function obter(usuarioId, id) {
  const [conta] = await db.query(`${SELECT_CONTA} WHERE c.usuario_id = $1 AND c.id = $2`, [usuarioId, id]);
  if (!conta) throw AppError.notFound('Conta não encontrada.');
  return conta;
}

export async function criar(usuarioId, dados) {
  const [{ id }] = await db.query(
    `INSERT INTO contas (usuario_id, nome, tipo, saldo_inicial, data_abertura, descricao)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [usuarioId, dados.nome, dados.tipo, dados.saldoInicial, dados.dataAbertura, dados.descricao],
  );
  return obter(usuarioId, id);
}

export async function atualizar(usuarioId, id, dados) {
  const [row] = await db.query(
    `UPDATE contas SET nome = $3, tipo = $4, saldo_inicial = $5, data_abertura = $6, descricao = $7
      WHERE usuario_id = $1 AND id = $2 RETURNING id`,
    [usuarioId, id, dados.nome, dados.tipo, dados.saldoInicial, dados.dataAbertura, dados.descricao],
  );
  if (!row) throw AppError.notFound('Conta não encontrada.');
  return obter(usuarioId, id);
}

export async function alterarStatus(usuarioId, id, ativa) {
  const [row] = await db.query(
    'UPDATE contas SET ativa = $3 WHERE usuario_id = $1 AND id = $2 RETURNING id',
    [usuarioId, id, ativa],
  );
  if (!row) throw AppError.notFound('Conta não encontrada.');
  return obter(usuarioId, id);
}

/** Exclusão só é permitida sem histórico; com histórico a conta deve ser desativada (RF06.5/06.6). */
export async function excluir(usuarioId, id) {
  await obter(usuarioId, id);
  const [uso] = await db.query(
    `SELECT EXISTS (SELECT 1 FROM movimentacoes WHERE conta_id = $1)
         OR EXISTS (SELECT 1 FROM transferencias WHERE conta_origem_id = $1 OR conta_destino_id = $1)
         OR EXISTS (SELECT 1 FROM contas_fixas WHERE conta_id = $1) AS em_uso`,
    [id],
  );
  if (uso.em_uso) {
    throw AppError.conflict('A conta possui movimentações ou contas fixas e não pode ser excluída. Desative-a para preservar o histórico.');
  }
  await db.query('DELETE FROM contas WHERE usuario_id = $1 AND id = $2', [usuarioId, id]);
}

/** Garante que a conta existe, pertence ao usuário e está ativa. */
export async function assertContaAtiva(q, usuarioId, contaId, rotulo = 'Conta') {
  const [conta] = await q.query('SELECT ativa FROM contas WHERE id = $1 AND usuario_id = $2', [contaId, usuarioId]);
  if (!conta) throw AppError.badRequest(`${rotulo} não encontrada.`);
  if (!conta.ativa) throw AppError.badRequest(`${rotulo} está desativada.`);
}
