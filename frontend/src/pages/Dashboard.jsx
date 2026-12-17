import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { formatDate, formatMoney, TIPOS_CONTA } from '../utils/format';
import PeriodFilter, { periodoInicial } from '../components/PeriodFilter';
import BarChart from '../components/charts/BarChart';
import DonutChart from '../components/charts/DonutChart';
import { PageHeader, StatCard, Money, EmptyState, ErrorState, PageLoader, Badge, CategoryDot } from '../components/ui';

function Variacao({ atual, anterior, inverso = false }) {
  const a = Number(atual);
  const b = Number(anterior);
  if (!b) return <span className="muted">Sem dados no período anterior</span>;
  const pct = ((a - b) / Math.abs(b)) * 100;
  const bom = inverso ? pct <= 0 : pct >= 0;
  return (
    <span className={bom ? 'text-pos' : 'text-neg'}>
      {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1).replace('.', ',')}% vs. período anterior
    </span>
  );
}

export default function Dashboard() {
  const [periodo, setPeriodo] = useState(periodoInicial);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['relatorios', 'dashboard', periodo.inicio, periodo.fim],
    queryFn: () => api.get(`/relatorios/dashboard${qs({ inicio: periodo.inicio, fim: periodo.fim })}`),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${formatDate(periodo.inicio)} a ${formatDate(periodo.fim)}`}>
        <PeriodFilter value={periodo} onChange={setPeriodo} />
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && (
        <>
          <section className="grid grid--stats">
            <StatCard label="Saldo total" value={data.resumo.saldoTotal} icon="wallet" tone="brand"
              footer={<span className="muted">Soma das contas ativas</span>} />
            <StatCard label="Receitas" value={data.resumo.receitas.total} icon="receita" tone="pos"
              footer={<Variacao atual={data.resumo.receitas.total} anterior={data.resumo.anterior.receitas} />} />
            <StatCard label="Despesas" value={data.resumo.despesas.total} icon="despesa" tone="neg"
              footer={<Variacao atual={data.resumo.despesas.total} anterior={data.resumo.anterior.despesas} inverso />} />
            <StatCard label="Resultado do período" value={data.resumo.resultado} icon="chart"
              tone={Number(data.resumo.resultado) >= 0 ? 'pos' : 'neg'}
              footer={<span className="muted">Pendentes: {formatMoney(Number(data.resumo.receitas.pendente) - Number(data.resumo.despesas.pendente))}</span>} />
          </section>

          <section className="grid grid--2-1">
            <div className="card">
              <h2 className="card__title">Receitas x despesas (6 meses)</h2>
              <BarChart data={data.serieMensal} />
            </div>
            <div className="card">
              <h2 className="card__title">Despesas por categoria</h2>
              {data.despesasPorCategoria.length
                ? <DonutChart data={data.despesasPorCategoria} centerLabel="Despesas" />
                : <EmptyState icon="pie" title="Sem despesas no período" />}
            </div>
          </section>

          <section className="grid grid--2">
            <div className="card">
              <div className="card__head">
                <h2 className="card__title">Contas a pagar</h2>
                <Link to="/despesas" className="link-small">Ver despesas</Link>
              </div>
              {data.proximasDespesas.length ? (
                <ul className="list">
                  {data.proximasDespesas.map((m) => (
                    <li key={m.id} className="list__item">
                      <div className="list__main">
                        <span className="truncate">{m.descricao}</span>
                        <small className="muted">Vence em {formatDate(m.data)}</small>
                      </div>
                      <div className="list__side">
                        <Money value={m.valor} />
                        {m.vencida ? <Badge tone="danger">Vencida</Badge> : <Badge tone="warn">A vencer</Badge>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState icon="check" title="Nenhuma conta próxima do vencimento" />}
            </div>

            <div className="card">
              <div className="card__head">
                <h2 className="card__title">Movimentações recentes</h2>
              </div>
              {data.recentes.length ? (
                <ul className="list">
                  {data.recentes.map((m) => (
                    <li key={m.id} className="list__item">
                      <CategoryDot color={m.categoria_cor} />
                      <div className="list__main">
                        <span className="truncate">{m.descricao}</span>
                        <small className="muted">{m.categoria_nome} · {formatDate(m.data_efetivacao ?? m.data)}</small>
                      </div>
                      <div className="list__side">
                        <Money value={m.tipo === 'despesa' ? -m.valor : m.valor} signed />
                        {m.status === 'pendente' && <Badge>Pendente</Badge>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon="receita" title="Nenhuma movimentação ainda"
                  action={<Link to="/receitas" className="btn btn--primary">Lançar primeira receita</Link>} />
              )}
            </div>
          </section>

          <section className="card">
            <div className="card__head">
              <h2 className="card__title">Saldo por conta</h2>
              <Link to="/contas" className="link-small">Gerenciar contas</Link>
            </div>
            <div className="accounts">
              {data.contas.map((c) => (
                <div key={c.id} className="account-chip">
                  <small className="muted">{TIPOS_CONTA[c.tipo]}</small>
                  <span className="truncate">{c.nome}</span>
                  <Money value={c.saldo} signed />
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}
