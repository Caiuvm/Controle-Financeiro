import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useApiMutation } from '../hooks/useApiMutation';
import { api, qs } from '../api/client';
import { formatDate, formatMoney } from '../utils/format';
import { hoje } from '../utils/dates';
import Icon from '../components/Icon';
import PeriodFilter, { descreverPeriodo, periodoInicial } from '../components/PeriodFilter';
import DonutChart from '../components/charts/DonutChart';
import { PageHeader, StatCard, Money, EmptyState, ErrorState, PageLoader, Badge } from '../components/ui';
import { MetasResumo, MovimentacoesRecentes, OrcamentosDoMes, ProximosVencimentos, SaldoPorConta } from './DashboardCards';

function Variacao({ atual, anterior, inverso = false }) {
  const a = Number(atual);
  const b = Number(anterior);
  if (!b) return <span className="muted">Sem dados no período anterior</span>;
  const pct = ((a - b) / Math.abs(b)) * 100;
  if (a === b) return <span className="muted">Igual ao período anterior</span>;
  const bom = inverso ? pct <= 0 : pct >= 0;
  return (
    <span className={bom ? 'text-pos' : 'text-neg'}>
      {pct >= 0 ? '▲' : '▼'} {Math.abs(pct).toFixed(1).replace('.', ',')}% vs. período anterior
    </span>
  );
}

function ResumoContasFixas({ label, dados, feitas, falta }) {
  if (!dados.quantidade) return null;
  return (
    <div>
      <small className="muted">{label}</small>
      <Money value={dados.total} />
      <small className="muted">
        {dados.efetivadas} de {dados.quantidade} {dados.quantidade === 1 ? feitas.slice(0, -1) : feitas}
        {Number(dados.pendente) > 0 && <> · {falta} <Money value={dados.pendente} /></>}
      </small>
    </div>
  );
}

/** Lançamento de conta fixa com a caixinha "Paguei" / "Recebi". */
function ItemMarcavel({ mov: m, marcar }) {
  const receita = m.tipo === 'receita';
  const feita = marcar.isPending && marcar.variables.id === m.id ? marcar.variables.feita : m.status === 'efetivada';
  return (
    <li>
      <label className="list__item list__item--check">
        <input type="checkbox" checked={feita} disabled={marcar.isPending}
          aria-label={`${receita ? 'Recebi' : 'Paguei'} ${m.descricao}`}
          onChange={(e) => marcar.mutate({ id: m.id, feita: e.target.checked, tipo: m.tipo })} />
        <span className="list__main">
          <span className="truncate">{m.descricao}</span>
          <small className="muted">
            {m.data_efetivacao
              ? `${receita ? 'Recebida' : 'Paga'} em ${formatDate(m.data_efetivacao)}`
              : `${receita ? 'Prevista para' : m.vencida ? 'Venceu em' : 'Vence em'} ${formatDate(m.data)}`}
          </small>
        </span>
        <span className="list__side">
          <Money value={receita ? m.valor : -m.valor} signed />
          {feita ? <Badge tone="ok">{receita ? 'Recebida' : 'Paga'}</Badge>
            : m.vencida ? <Badge tone="danger">{receita ? 'Atrasada' : 'Vencida'}</Badge>
              : <Badge>Pendente</Badge>}
        </span>
      </label>
    </li>
  );
}

/** Contas fixas do período, com a caixinha "Paguei" / "Recebi". */
function CardContasFixas({ dados, marcar }) {
  const quantidade = dados.receitas.quantidade + dados.despesas.quantidade;
  const ocultas = quantidade - dados.itens.length;
  return (
    <div className="card">
      <div className="card__head">
        <h2 className="card__title">Contas fixas</h2>
        <Link to="/contas-fixas" className="link-small">Ver contas fixas</Link>
      </div>
      {quantidade ? (
        <>
          <div className="fixed-summary">
            <ResumoContasFixas label="A receber no período" dados={dados.receitas} feitas="recebidas" falta="falta" />
            <ResumoContasFixas label="A pagar no período" dados={dados.despesas} feitas="pagas" falta="falta" />
          </div>
          <ul className="list list--cols">
            {dados.itens.map((m) => <ItemMarcavel key={m.id} mov={m} marcar={marcar} />)}
          </ul>
          {ocultas > 0 && <p className="muted small">E mais {ocultas} no período.</p>}
        </>
      ) : <EmptyState icon="calendar" title="Nenhuma conta fixa no período" />}
    </div>
  );
}

export default function Dashboard() {
  const marcar = useApiMutation(
    ({ id, feita }) => api.patch(`/movimentacoes/${id}/status`, {
      status: feita ? 'efetivada' : 'pendente', dataEfetivacao: feita ? hoje() : null,
    }),
    { success: (_d, v) => (v.feita ? `Marcada como ${v.tipo === 'receita' ? 'recebida' : 'paga'}.` : 'Voltou para pendente.') },
  );
  const [periodo, setPeriodo] = useState(periodoInicial);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['relatorios', 'dashboard', periodo.inicio, periodo.fim],
    queryFn: () => api.get(`/relatorios/dashboard${qs({ inicio: periodo.inicio, fim: periodo.fim })}`),
    placeholderData: keepPreviousData,
  });

  const doPeriodo = qs({ inicio: periodo.inicio, fim: periodo.fim });

  return (
    <>
      <PageHeader title="Dashboard" subtitle={descreverPeriodo(periodo)}>
        <PeriodFilter value={periodo} onChange={setPeriodo} />
        <Link to="/despesas?nova=1" className="btn btn--despesa"><Icon name="plus" size={18} /> Despesa</Link>
        <Link to="/receitas?nova=1" className="btn btn--receita"><Icon name="plus" size={18} /> Receita</Link>
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && (
        <>
          <section className="grid grid--stats">
            <StatCard label="Saldo total" value={data.resumo.saldoTotal} icon="wallet" tone="brand"
              footer={data.resumo.saldoPrevisto === null
                ? <span className="muted">Soma das contas ativas</span>
                : (
                  <span className="muted" title="Saldo das contas ativas depois de pagar e receber tudo o que está pendente até esta data">
                    Previsto em {formatDate(data.resumo.periodo.fim)}: <Money value={data.resumo.saldoPrevisto} signed />
                  </span>
                )} />
            <StatCard label="Receitas" value={data.resumo.receitas.total} icon="receita" tone="pos" to={`/receitas${doPeriodo}`}
              footer={<Variacao atual={data.resumo.receitas.total} anterior={data.resumo.anterior.receitas} />} />
            <StatCard label="Despesas" value={data.resumo.despesas.total} icon="despesa" tone="neg" to={`/despesas${doPeriodo}`}
              footer={<Variacao atual={data.resumo.despesas.total} anterior={data.resumo.anterior.despesas} inverso />} />
            <StatCard label="Resultado do período" value={data.resumo.resultado} icon="chart"
              tone={Number(data.resumo.resultado) >= 0 ? 'pos' : 'neg'}
              footer={<span className="muted">Pendentes: {formatMoney(Number(data.resumo.receitas.pendente) - Number(data.resumo.despesas.pendente))}</span>} />
          </section>

          <section className="grid grid--2-1">
            <MovimentacoesRecentes itens={data.recentes} periodo={periodo} />
            <div className="card">
              <h2 className="card__title">Despesas por categoria</h2>
              {data.despesasPorCategoria.length
                ? <DonutChart data={data.despesasPorCategoria} centerLabel="Despesas" mostrarValores />
                : <EmptyState icon="pie" title="Sem despesas no período" />}
            </div>
          </section>

          <section className="grid grid--trio">
            <OrcamentosDoMes periodo={periodo} />
            <MetasResumo />
            <div className="stack stack--cards">
              <ProximosVencimentos itens={data.proximasDespesas} marcar={marcar} />
              <SaldoPorConta contas={data.contas} />
            </div>
          </section>

          <CardContasFixas dados={data.contasFixas} marcar={marcar} />
        </>
      )}
    </>
  );
}
