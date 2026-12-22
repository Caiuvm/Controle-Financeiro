import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { api, qs, download } from '../api/client';
import { useToast } from '../contexts/ToastContext';
import { formatDate, formatMoney, formatMonth, formatPercent } from '../utils/format';
import { periodoPreset } from '../utils/dates';
import Icon from '../components/Icon';
import PeriodFilter, { descreverPeriodo } from '../components/PeriodFilter';
import BarChart from '../components/charts/BarChart';
import DonutChart from '../components/charts/DonutChart';
import LineChart from '../components/charts/LineChart';
import { PageHeader, Money, EmptyState, ErrorState, PageLoader, CategoryDot } from '../components/ui';

function Comparativo({ label, atual, anterior, inverso }) {
  const a = Number(atual);
  const b = Number(anterior);
  const diff = a - b;
  const pct = b ? (diff / Math.abs(b)) * 100 : null;
  const bom = inverso ? diff <= 0 : diff >= 0;
  return (
    <div className="compare">
      <small className="muted">{label}</small>
      <strong>{formatMoney(a)}</strong>
      <span className="muted small">Anterior: {formatMoney(b)}</span>
      <span className={`small ${bom ? 'text-pos' : 'text-neg'}`}>
        {diff === 0 ? 'Sem mudança' : `${diff > 0 ? '▲' : '▼'} ${formatMoney(Math.abs(diff))}`}{diff !== 0 && pct !== null && ` (${formatPercent(Math.abs(pct))})`}
      </span>
    </div>
  );
}

function TabelaCategorias({ itens }) {
  return (
    <table className="table table--compact">
      <thead><tr><th>Categoria</th><th className="num">Qtd.</th><th className="num">Total</th><th className="num">%</th></tr></thead>
      <tbody>
        {itens.map((c) => (
          <tr key={c.categoria_id}>
            <td><CategoryDot color={c.categoria_cor} /> {c.categoria_nome}</td>
            <td className="num">{c.quantidade}</td>
            <td className="num"><Money value={c.total} /></td>
            <td className="num">{formatPercent(c.percentual)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Relatorios() {
  const toast = useToast();
  const [periodo, setPeriodo] = useState(() => ({ preset: 'semestre', ...periodoPreset('semestre') }));
  const p = qs({ inicio: periodo.inicio, fim: periodo.fim });

  const [resumo, categorias, mensal, evolucao] = useQueries({
    queries: ['resumo', 'categorias', 'mensal', 'evolucao-saldo'].map((r) => ({
      queryKey: ['relatorios', r, periodo.inicio, periodo.fim],
      queryFn: () => api.get(`/relatorios/${r}${p}`),
    })),
  });

  const loading = [resumo, categorias, mensal, evolucao].some((q) => q.isLoading);
  const error = [resumo, categorias, mensal, evolucao].find((q) => q.error)?.error;
  const despesas = categorias.data?.filter((c) => c.tipo === 'despesa') ?? [];
  const receitas = categorias.data?.filter((c) => c.tipo === 'receita') ?? [];

  const exportarCsv = () => download(`/relatorios/exportar.csv${p}`, 'movimentacoes.csv').catch((e) => toast.error(e.message));

  return (
    <>
      <PageHeader title="Relatórios" subtitle={descreverPeriodo(periodo)}>
        <PeriodFilter value={periodo} onChange={setPeriodo} />
        <button type="button" className="btn btn--ghost no-print" onClick={exportarCsv}><Icon name="download" size={18} /> Baixar planilha</button>
        <button type="button" className="btn btn--ghost no-print" onClick={() => window.print()}><Icon name="printer" size={18} /> Imprimir ou PDF</button>
      </PageHeader>

      {loading && <PageLoader />}
      {error && <ErrorState error={error} />}
      {!loading && !error && (
        <div className="report">
          <section className="card">
            <h2 className="card__title">Comparativo com o período anterior</h2>
            <p className="muted small">
              Período anterior: {formatDate(resumo.data.anterior.periodo.inicio)} a {formatDate(resumo.data.anterior.periodo.fim)}
            </p>
            <div className="grid grid--3">
              <Comparativo label="Receitas" atual={resumo.data.receitas.total} anterior={resumo.data.anterior.receitas} />
              <Comparativo label="Despesas" atual={resumo.data.despesas.total} anterior={resumo.data.anterior.despesas} inverso />
              <Comparativo label="Resultado" atual={resumo.data.resultado} anterior={resumo.data.anterior.resultado} />
            </div>
          </section>

          <section className="card">
            <h2 className="card__title">Receitas x despesas por mês</h2>
            <BarChart data={mensal.data} />
            <div className="table-scroll">
              <table className="table table--compact">
                <thead><tr><th>Mês</th><th className="num">Receitas</th><th className="num">Despesas</th><th className="num">Resultado</th></tr></thead>
                <tbody>
                  {mensal.data.map((m) => (
                    <tr key={m.mes}>
                      <td>{formatMonth(m.mes)}</td>
                      <td className="num"><Money value={m.receitas} /></td>
                      <td className="num"><Money value={m.despesas} /></td>
                      <td className="num"><Money value={m.resultado} signed /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid grid--2">
            <section className="card">
              <h2 className="card__title">Despesas por categoria</h2>
              {despesas.length ? <><DonutChart data={despesas} centerLabel="Despesas" /><TabelaCategorias itens={despesas} /></>
                : <EmptyState icon="pie" title="Sem despesas no período" />}
            </section>
            <section className="card">
              <h2 className="card__title">Receitas por categoria</h2>
              {receitas.length ? <><DonutChart data={receitas} centerLabel="Receitas" /><TabelaCategorias itens={receitas} /></>
                : <EmptyState icon="pie" title="Sem receitas no período" />}
            </section>
          </div>

          <section className="card">
            <h2 className="card__title">Evolução do saldo</h2>
            <p className="muted small">Patrimônio ao final de cada mês, considerando apenas movimentações efetivadas.</p>
            <LineChart data={evolucao.data} />
          </section>
        </div>
      )}
    </>
  );
}
