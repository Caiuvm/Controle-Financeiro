import { db } from '../../db/index.js';
import { periodoAnterior, resolvePeriodo, today } from '../../utils/dates.js';
import { SELECT_MOV } from '../movimentacoes/movimentacoes.service.js';

/*
 * Relatórios usam a data de competência (data de recebimento/vencimento).
 * Transferências não entram em receitas/despesas (RF07.4).
 */

async function totais(usuarioId, { inicio, fim }) {
  const [row] = await db.query(
    `SELECT
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'receita' AND status = 'efetivada'), 0) AS rec_efetivado,
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'receita' AND status = 'pendente'), 0)  AS rec_pendente,
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'receita'), 0)                          AS rec_total,
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'despesa' AND status = 'efetivada'), 0) AS desp_efetivado,
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'despesa' AND status = 'pendente'), 0)  AS desp_pendente,
       COALESCE(SUM(valor) FILTER (WHERE tipo = 'despesa'), 0)                          AS desp_total,
       COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor ELSE -valor END), 0)          AS resultado,
       COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor ELSE -valor END)
                FILTER (WHERE status = 'efetivada'), 0)                                 AS resultado_efetivado
     FROM movimentacoes
     WHERE usuario_id = $1 AND data BETWEEN $2 AND $3`,
    [usuarioId, inicio, fim],
  );
  return {
    receitas: { efetivado: row.rec_efetivado, pendente: row.rec_pendente, total: row.rec_total },
    despesas: { efetivado: row.desp_efetivado, pendente: row.desp_pendente, total: row.desp_total },
    resultado: row.resultado,
    resultadoEfetivado: row.resultado_efetivado,
  };
}

/** RN06: soma dos saldos efetivos das contas ativas. */
export async function saldoTotal(usuarioId) {
  const [row] = await db.query(
    `SELECT COALESCE(SUM(s.saldo), 0) AS saldo
       FROM contas c JOIN vw_saldos_contas s ON s.conta_id = c.id
      WHERE c.usuario_id = $1 AND c.ativa`,
    [usuarioId],
  );
  return row.saldo;
}

/**
 * Saldo das contas ativas ao final do período, se tudo o que está pendente até lá
 * (inclusive parcelas de contas fixas) for pago e recebido. Não se aplica a períodos encerrados.
 */
async function saldoPrevisto(usuarioId, fim) {
  if (fim < today()) return null;
  const [row] = await db.query(
    `SELECT (SELECT COALESCE(SUM(s.saldo), 0)
               FROM contas c JOIN vw_saldos_contas s ON s.conta_id = c.id
              WHERE c.usuario_id = $1 AND c.ativa)
          + (SELECT COALESCE(SUM(CASE WHEN m.tipo = 'receita' THEN m.valor ELSE -m.valor END), 0)
               FROM movimentacoes m JOIN contas c ON c.id = m.conta_id
              WHERE m.usuario_id = $1 AND c.ativa AND m.status = 'pendente' AND m.data <= $2) AS saldo`,
    [usuarioId, fim],
  );
  return row.saldo;
}

/** RF02.2–02.5 e RF10.5 (comparação com o período anterior de mesma duração). */
export async function resumo(usuarioId, filtros) {
  const periodo = resolvePeriodo(filtros);
  const anterior = periodoAnterior(periodo);
  const [atual, ant, saldo, previsto] = await Promise.all([
    totais(usuarioId, periodo),
    totais(usuarioId, anterior),
    saldoTotal(usuarioId),
    saldoPrevisto(usuarioId, periodo.fim),
  ]);
  return {
    periodo,
    ...atual,
    saldoTotal: saldo,
    saldoPrevisto: previsto,
    anterior: {
      periodo: anterior,
      receitas: ant.receitas.total,
      despesas: ant.despesas.total,
      resultado: ant.resultado,
    },
  };
}

/** RF10.3 / RF10.4 */
export async function porCategoria(usuarioId, filtros) {
  const { inicio, fim } = resolvePeriodo(filtros);
  return db.query(
    `SELECT cat.id AS categoria_id, cat.nome AS categoria_nome, cat.cor AS categoria_cor, m.tipo,
            SUM(m.valor) AS total, count(*)::int AS quantidade,
            round(SUM(m.valor) * 100 / NULLIF(SUM(SUM(m.valor)) OVER (PARTITION BY m.tipo), 0), 1) AS percentual
       FROM movimentacoes m JOIN categorias cat ON cat.id = m.categoria_id
      WHERE m.usuario_id = $1 AND m.data BETWEEN $2 AND $3 AND ($4::text IS NULL OR m.tipo = $4)
      GROUP BY cat.id, cat.nome, cat.cor, m.tipo
      ORDER BY m.tipo, total DESC`,
    [usuarioId, inicio, fim, filtros.tipo ?? null],
  );
}

/** RF02.6 / RF10.5: receitas x despesas mês a mês. */
export async function mensal(usuarioId, filtros) {
  const { inicio, fim } = resolvePeriodo(filtros);
  return db.query(
    `WITH meses AS (
       SELECT generate_series(date_trunc('month', $2::date), date_trunc('month', $3::date), interval '1 month')::date AS mes
     )
     SELECT to_char(ms.mes, 'YYYY-MM') AS mes,
            COALESCE(SUM(m.valor) FILTER (WHERE m.tipo = 'receita'), 0) AS receitas,
            COALESCE(SUM(m.valor) FILTER (WHERE m.tipo = 'despesa'), 0) AS despesas,
            COALESCE(SUM(CASE WHEN m.tipo = 'receita' THEN m.valor ELSE -m.valor END), 0) AS resultado
       FROM meses ms
       LEFT JOIN movimentacoes m
              ON m.usuario_id = $1 AND m.data BETWEEN $2 AND $3
             AND m.data >= ms.mes AND m.data < ms.mes + interval '1 month'
      GROUP BY ms.mes ORDER BY ms.mes`,
    [usuarioId, inicio, fim],
  );
}

/** RF10.6: patrimônio ao final de cada mês (apenas movimentações efetivadas). */
export async function evolucaoSaldo(usuarioId, filtros) {
  const { inicio, fim } = resolvePeriodo(filtros);
  return db.query(
    `WITH meses AS (
       SELECT ms::date AS mes, LEAST((ms + interval '1 month' - interval '1 day')::date, $3::date) AS ultimo_dia
         FROM generate_series(date_trunc('month', $2::date), date_trunc('month', $3::date), interval '1 month') ms
     )
     SELECT to_char(mes, 'YYYY-MM') AS mes,
            (SELECT COALESCE(SUM(saldo_inicial), 0) FROM contas
              WHERE usuario_id = $1 AND data_abertura <= ultimo_dia)
          + (SELECT COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor ELSE -valor END), 0)
               FROM movimentacoes
              WHERE usuario_id = $1 AND status = 'efetivada' AND data_efetivacao <= ultimo_dia) AS saldo
       FROM meses ORDER BY mes`,
    [usuarioId, inicio, fim],
  );
}

/** Contas fixas do período: totais por tipo e as primeiras da lista (pendentes antes das concluídas). */
async function contasFixasDoPeriodo(usuarioId, { inicio, fim }) {
  const doPeriodo = 'm.usuario_id = $1 AND m.conta_fixa_id IS NOT NULL AND m.data BETWEEN $2 AND $3';
  const [totais, itens] = await Promise.all([
    db.query(
      `SELECT t.tipo, count(m.id)::int AS quantidade,
              (count(m.id) FILTER (WHERE m.status = 'efetivada'))::int AS efetivadas,
              COALESCE(SUM(m.valor), 0) AS total,
              COALESCE(SUM(m.valor) FILTER (WHERE m.status = 'pendente'), 0) AS pendente
         FROM (VALUES ('receita'), ('despesa')) AS t(tipo)
         LEFT JOIN movimentacoes m ON m.tipo = t.tipo AND ${doPeriodo}
        GROUP BY t.tipo`,
      [usuarioId, inicio, fim],
    ),
    db.query(
      `SELECT m.id, m.tipo, m.descricao, m.valor, m.data, m.data_efetivacao, m.status,
              (m.status = 'pendente' AND m.data < $4::date) AS vencida
         FROM movimentacoes m
        WHERE ${doPeriodo}
        ORDER BY (m.status = 'efetivada'), m.data, m.descricao LIMIT 8`,
      [usuarioId, inicio, fim, today()],
    ),
  ]);
  const doTipo = (tipo) => {
    const { tipo: _t, ...valores } = totais.find((t) => t.tipo === tipo);
    return valores;
  };
  return { receitas: doTipo('receita'), despesas: doTipo('despesa'), itens };
}

const RECENTES_POR_TIPO = 5;
const DIAS_PROXIMOS_VENCIMENTOS = 30;

/**
 * Movimentações do período, das mais novas para as mais antigas; as que ainda vão acontecer ficam por último.
 * Traz as primeiras de cada tipo, para o filtro Receitas/Despesas da tela nunca ficar vazio à toa.
 */
async function recentesDoPeriodo(usuarioId, { inicio, fim }) {
  const futura = `(status = 'pendente' AND data > $2::date)`;
  const ordem = `${futura}, CASE WHEN ${futura} THEN data END, data DESC, criado_em DESC`;
  const rows = await db.query(
    `SELECT * FROM (
       SELECT x.*, row_number() OVER (PARTITION BY tipo ORDER BY ${ordem}) AS posicao
         FROM (${SELECT_MOV} WHERE m.usuario_id = $1 AND m.data BETWEEN $3 AND $4) x
     ) y WHERE posicao <= ${RECENTES_POR_TIPO} ORDER BY ${ordem}`,
    [usuarioId, today(), inicio, fim],
  );
  return rows.map(({ posicao: _p, ...m }) => m);
}

/** Dados consolidados do dashboard em uma única chamada (RF02). */
export async function dashboard(usuarioId, filtros) {
  const periodo = resolvePeriodo(filtros);
  const hoje = today();

  const [res, categorias, recentes, proximas, contas, contasFixas] = await Promise.all([
    resumo(usuarioId, periodo),
    porCategoria(usuarioId, { ...periodo, tipo: 'despesa' }),
    recentesDoPeriodo(usuarioId, periodo),
    db.query(
      `${SELECT_MOV} WHERE m.usuario_id = $1 AND m.tipo = 'despesa' AND m.status = 'pendente'
          AND m.data <= $2::date + ${DIAS_PROXIMOS_VENCIMENTOS}
        ORDER BY m.data LIMIT 5`,
      [usuarioId, hoje],
    ),
    db.query(
      `SELECT c.id, c.nome, c.tipo, s.saldo FROM contas c JOIN vw_saldos_contas s ON s.conta_id = c.id
        WHERE c.usuario_id = $1 AND c.ativa ORDER BY s.saldo DESC`,
      [usuarioId],
    ),
    contasFixasDoPeriodo(usuarioId, periodo),
  ]);

  return { resumo: res, despesasPorCategoria: categorias, recentes, proximasDespesas: proximas, contas, contasFixas };
}

// ------------------------------------------------------------------ CSV (RF10.7)

const csvCell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // evita injeção de fórmulas
  return /[";\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const brNumber = (v) => String(v).replace('.', ',');
const brDate = (v) => (v ? v.split('-').reverse().join('/') : '');

export async function exportarCsv(usuarioId, filtros) {
  const { inicio, fim } = resolvePeriodo(filtros);
  const rows = await db.query(
    `${SELECT_MOV} WHERE m.usuario_id = $1 AND m.data BETWEEN $3 AND $4
       AND ($5::text IS NULL OR m.tipo = $5)
     ORDER BY m.data, m.criado_em`,
    [usuarioId, today(), inicio, fim, filtros.tipo ?? null],
  );
  const header = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Status', 'Data efetivação', 'Valor', 'Observações'];
  const lines = rows.map((m) => [
    brDate(m.data), m.tipo === 'receita' ? 'Receita' : 'Despesa', m.descricao, m.categoria_nome, m.conta_nome,
    m.status === 'efetivada' ? (m.tipo === 'receita' ? 'Recebida' : 'Paga') : 'Pendente',
    brDate(m.data_efetivacao), brNumber(m.tipo === 'despesa' ? `-${m.valor}` : m.valor), m.observacoes,
  ]);
  const csv = [header, ...lines].map((l) => l.map(csvCell).join(';')).join('\r\n');
  return { csv: `﻿${csv}`, nome: `movimentacoes_${inicio}_a_${fim}.csv` };
}
