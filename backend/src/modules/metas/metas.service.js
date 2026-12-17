import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';

const SELECT = `
  SELECT id, nome, valor_alvo, valor_acumulado, data_prevista, descricao, criado_em,
         GREATEST(valor_alvo - valor_acumulado, 0) AS valor_restante,
         LEAST(round(valor_acumulado * 100 / valor_alvo, 1), 100) AS percentual,
         (valor_acumulado >= valor_alvo) AS concluida
    FROM metas`;

export const listar = (usuarioId) =>
  db.query(`${SELECT} WHERE usuario_id = $1 ORDER BY concluida, data_prevista NULLS LAST, nome`, [usuarioId]);

async function obter(usuarioId, id) {
  const [meta] = await db.query(`${SELECT} WHERE usuario_id = $1 AND id = $2`, [usuarioId, id]);
  if (!meta) throw AppError.notFound('Meta não encontrada.');
  return meta;
}

export async function criar(usuarioId, d) {
  const [{ id }] = await db.query(
    `INSERT INTO metas (usuario_id, nome, valor_alvo, valor_acumulado, data_prevista, descricao)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [usuarioId, d.nome, d.valorAlvo, d.valorAcumulado, d.dataPrevista, d.descricao],
  );
  return obter(usuarioId, id);
}

export async function atualizar(usuarioId, id, d) {
  const [row] = await db.query(
    `UPDATE metas SET nome = $3, valor_alvo = $4, valor_acumulado = $5, data_prevista = $6, descricao = $7
      WHERE id = $1 AND usuario_id = $2 RETURNING id`,
    [id, usuarioId, d.nome, d.valorAlvo, d.valorAcumulado, d.dataPrevista, d.descricao],
  );
  if (!row) throw AppError.notFound('Meta não encontrada.');
  return obter(usuarioId, id);
}

/** RF09.3: atualização atômica do valor acumulado (sem condição de corrida). */
export async function aportar(usuarioId, id, { valor }) {
  await obter(usuarioId, id);
  const [row] = await db.query(
    `UPDATE metas SET valor_acumulado = valor_acumulado + $3
      WHERE id = $1 AND usuario_id = $2 AND valor_acumulado + $3 >= 0 RETURNING id`,
    [id, usuarioId, valor],
  );
  if (!row) throw AppError.badRequest('O resgate não pode ser maior que o valor acumulado.');
  return obter(usuarioId, id);
}

export async function excluir(usuarioId, id) {
  const [row] = await db.query('DELETE FROM metas WHERE id = $1 AND usuario_id = $2 RETURNING id', [id, usuarioId]);
  if (!row) throw AppError.notFound('Meta não encontrada.');
}
