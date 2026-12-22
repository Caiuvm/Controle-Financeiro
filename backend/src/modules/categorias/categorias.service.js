import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';

const SELECT = `SELECT id, nome, tipo, cor, ativa, (usuario_id IS NULL) AS predefinida FROM categorias`;

export function listar(usuarioId, { tipo, incluirInativas = false } = {}) {
  return db.query(
    `${SELECT}
      WHERE (usuario_id IS NULL OR usuario_id = $1)
        AND ($2::text IS NULL OR tipo = $2)
        AND ($3 OR ativa)
      ORDER BY tipo, (usuario_id IS NULL) DESC, nome`,
    [usuarioId, tipo ?? null, incluirInativas],
  );
}

/** Retorna uma categoria personalizada do usuário (predefinidas não são editáveis). */
async function obterPropria(usuarioId, id) {
  const [cat] = await db.query(`${SELECT} WHERE id = $1 AND (usuario_id IS NULL OR usuario_id = $2)`, [id, usuarioId]);
  if (!cat) throw AppError.notFound('Categoria não encontrada.');
  if (cat.predefinida) throw AppError.badRequest('Categorias predefinidas não podem ser alteradas.');
  return cat;
}

async function assertNomeDisponivel(usuarioId, { nome, tipo, ignorarId = null }) {
  const [dup] = await db.query(
    `SELECT 1 FROM categorias
      WHERE (usuario_id IS NULL OR usuario_id = $1) AND tipo = $2 AND lower(nome) = lower($3)
        AND ($4::uuid IS NULL OR id <> $4)`,
    [usuarioId, tipo, nome, ignorarId],
  );
  if (dup) throw AppError.conflict(`Já existe uma categoria de ${tipo} com este nome.`);
}

export async function criar(usuarioId, { nome, tipo, cor }) {
  await assertNomeDisponivel(usuarioId, { nome, tipo });
  const [cat] = await db.query(
    `INSERT INTO categorias (usuario_id, nome, tipo, cor) VALUES ($1, $2, $3, $4)
     RETURNING id, nome, tipo, cor, ativa, false AS predefinida`,
    [usuarioId, nome, tipo, cor],
  );
  return cat;
}

export async function atualizar(usuarioId, id, { nome, cor }) {
  const atual = await obterPropria(usuarioId, id);
  await assertNomeDisponivel(usuarioId, { nome, tipo: atual.tipo, ignorarId: id });
  const [cat] = await db.query(
    `UPDATE categorias SET nome = $3, cor = $4 WHERE id = $1 AND usuario_id = $2
     RETURNING id, nome, tipo, cor, ativa, false AS predefinida`,
    [id, usuarioId, nome, cor],
  );
  return cat;
}

export async function alterarStatus(usuarioId, id, ativa) {
  await obterPropria(usuarioId, id);
  const [cat] = await db.query(
    `UPDATE categorias SET ativa = $3 WHERE id = $1 AND usuario_id = $2
     RETURNING id, nome, tipo, cor, ativa, false AS predefinida`,
    [id, usuarioId, ativa],
  );
  return cat;
}

/** RF05.4: exclui se não houver movimentações vinculadas; caso contrário, orienta a desativação. */
export async function excluir(usuarioId, id) {
  await obterPropria(usuarioId, id);
  const [uso] = await db.query(
    `SELECT EXISTS (SELECT 1 FROM movimentacoes WHERE categoria_id = $1)
         OR EXISTS (SELECT 1 FROM contas_fixas WHERE categoria_id = $1) AS em_uso`,
    [id],
  );
  if (uso.em_uso) {
    throw AppError.conflict('A categoria possui movimentações ou contas fixas vinculadas. Desative-a para preservar o histórico.');
  }
  await db.query('DELETE FROM categorias WHERE id = $1 AND usuario_id = $2', [id, usuarioId]);
}

/** Garante que a categoria é visível ao usuário e compatível com o tipo (RN09). */
export async function assertCategoriaValida(q, usuarioId, categoriaId, tipo, { exigirAtiva = true } = {}) {
  const [cat] = await q.query(
    'SELECT tipo, ativa FROM categorias WHERE id = $1 AND (usuario_id IS NULL OR usuario_id = $2)',
    [categoriaId, usuarioId],
  );
  if (!cat) throw AppError.badRequest('Categoria não encontrada.');
  if (cat.tipo !== tipo) throw AppError.badRequest(`A categoria selecionada não é de ${tipo}.`);
  if (exigirAtiva && !cat.ativa) throw AppError.badRequest('A categoria selecionada está desativada.');
}
