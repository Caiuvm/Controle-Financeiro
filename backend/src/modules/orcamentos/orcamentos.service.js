import { db } from '../../db/index.js';
import { AppError } from '../../utils/AppError.js';
import { firstDayOfMonth, today } from '../../utils/dates.js';
import { assertCategoriaValida } from '../categorias/categorias.service.js';

export const LIMITE_ALERTA = 80; // % de utilização que dispara alerta (RF08.5)

/**
 * Utilizado = despesas (pagas e pendentes) da categoria com data no mês:
 * compromissos assumidos também consomem o orçamento.
 */
const SELECT = `
  SELECT o.id, o.categoria_id, cat.nome AS categoria_nome, cat.cor AS categoria_cor,
         to_char(o.mes, 'YYYY-MM') AS mes, o.valor_limite,
         COALESCE(u.utilizado, 0) AS utilizado,
         o.valor_limite - COALESCE(u.utilizado, 0) AS restante,
         round(COALESCE(u.utilizado, 0) * 100 / o.valor_limite, 1) AS percentual
    FROM orcamentos o
    JOIN categorias cat ON cat.id = o.categoria_id
    LEFT JOIN LATERAL (
      SELECT SUM(m.valor) AS utilizado
        FROM movimentacoes m
       WHERE m.usuario_id = o.usuario_id AND m.tipo = 'despesa' AND m.categoria_id = o.categoria_id
         AND m.data >= o.mes AND m.data < o.mes + interval '1 month'
    ) u ON true`;

const comSituacao = (o) => {
  const p = Number(o.percentual);
  return { ...o, situacao: p >= 100 ? 'excedido' : p >= LIMITE_ALERTA ? 'alerta' : 'ok' };
};

export async function listar(usuarioId, { mes = today().slice(0, 7) } = {}) {
  const rows = await db.query(
    `${SELECT} WHERE o.usuario_id = $1 AND o.mes = $2 ORDER BY percentual DESC, categoria_nome`,
    [usuarioId, firstDayOfMonth(mes)],
  );
  return rows.map(comSituacao);
}

async function obter(usuarioId, id) {
  const [row] = await db.query(`${SELECT} WHERE o.usuario_id = $1 AND o.id = $2`, [usuarioId, id]);
  if (!row) throw AppError.notFound('Orçamento não encontrado.');
  return comSituacao(row);
}

export async function criar(usuarioId, { categoriaId, mes, valorLimite }) {
  await assertCategoriaValida(db, usuarioId, categoriaId, 'despesa');
  const [dup] = await db.query(
    'SELECT 1 FROM orcamentos WHERE usuario_id = $1 AND categoria_id = $2 AND mes = $3',
    [usuarioId, categoriaId, firstDayOfMonth(mes)],
  );
  if (dup) throw AppError.conflict('Já existe um orçamento para esta categoria neste mês.');
  const [{ id }] = await db.query(
    `INSERT INTO orcamentos (usuario_id, categoria_id, mes, valor_limite) VALUES ($1, $2, $3, $4) RETURNING id`,
    [usuarioId, categoriaId, firstDayOfMonth(mes), valorLimite],
  );
  return obter(usuarioId, id);
}

export async function atualizar(usuarioId, id, { valorLimite }) {
  const [row] = await db.query(
    'UPDATE orcamentos SET valor_limite = $3 WHERE id = $1 AND usuario_id = $2 RETURNING id',
    [id, usuarioId, valorLimite],
  );
  if (!row) throw AppError.notFound('Orçamento não encontrado.');
  return obter(usuarioId, id);
}

export async function excluir(usuarioId, id) {
  const [row] = await db.query('DELETE FROM orcamentos WHERE id = $1 AND usuario_id = $2 RETURNING id', [id, usuarioId]);
  if (!row) throw AppError.notFound('Orçamento não encontrado.');
}

/** Copia os limites de um mês para outro, ignorando categorias que já tenham orçamento no destino. */
export async function copiar(usuarioId, { de, para }) {
  const rows = await db.query(
    `INSERT INTO orcamentos (usuario_id, categoria_id, mes, valor_limite)
     SELECT usuario_id, categoria_id, $3, valor_limite FROM orcamentos WHERE usuario_id = $1 AND mes = $2
     ON CONFLICT (usuario_id, categoria_id, mes) DO NOTHING
     RETURNING id`,
    [usuarioId, firstDayOfMonth(de), firstDayOfMonth(para)],
  );
  return { copiados: rows.length };
}
