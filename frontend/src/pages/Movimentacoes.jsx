import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useCategorias, useContas } from '../hooks/useLookups';
import { useExcluirMovimentacao } from '../hooks/useExcluirMovimentacao';
import { formatDate, formatMonthLong } from '../utils/format';
import { PERIODO_TUDO, hoje, mesDoPeriodo } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PeriodFilter, { descreverPeriodo, periodoDoMes, periodoInicial } from '../components/PeriodFilter';
import { PageHeader, Money, Badge, CategoryDot, EmptyState, ErrorState, PageLoader, Pagination } from '../components/ui';
import MovimentacaoForm from './MovimentacaoForm';

const SEM_FILTROS = { status: '', categoriaId: '', contaId: '', busca: '' };

/** Outras telas abrem esta já filtrada: ?inicio=&fim=, ?periodo=tudo, ?status=, ?nova=1 */
function periodoDaUrl(params) {
  if (params.get('periodo') === 'tudo') return PERIODO_TUDO;
  const inicio = params.get('inicio');
  const fim = params.get('fim');
  if (!inicio || !fim) return periodoInicial();
  return { preset: mesDoPeriodo({ inicio, fim }) ? 'mes' : 'personalizado', inicio, fim };
}

const TEXTOS = {
  receita: { titulo: 'Receitas', data: 'Recebimento', singular: 'receita', nova: 'Nova receita', acao: 'Recebi', efetivar: 'Marcar como recebida', efetivada: 'Recebida' },
  todas: { titulo: 'Movimentações', singular: 'movimentação', efetivada: 'Paga ou recebida', data: 'Data' },
  despesa: { titulo: 'Despesas', data: 'Vencimento', singular: 'despesa', nova: 'Nova despesa', acao: 'Paguei', efetivar: 'Marcar como paga', efetivada: 'Paga' },
};

function StatusBadge({ mov, t }) {
  if (mov.status === 'efetivada') return <Badge tone="ok">{t.efetivada}</Badge>;
  if (mov.vencida) return <Badge tone="danger">Vencida</Badge>;
  if (mov.vence_em_breve) return <Badge tone="warn">Vence em breve</Badge>;
  return <Badge>Pendente</Badge>;
}

/** Lista de receitas, de despesas ou, sem `tipo`, das duas juntas. */
export default function Movimentacoes({ tipo }) {
  const t = TEXTOS[tipo ?? 'todas'];
  const onExcluir = useExcluirMovimentacao();
  const [params, setParams] = useSearchParams();
  const [periodo, setPeriodo] = useState(() => periodoDaUrl(params));
  const [filtros, setFiltros] = useState(() => ({ ...SEM_FILTROS, status: params.get('status') ?? '' }));
  const [filtrosAbertos, setFiltrosAbertos] = useState(false); // só no celular
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(() => (params.has('nova') ? {} : null)); // null | { tipo?, mov?: object }
  const tipoModal = modal?.mov?.tipo ?? modal?.tipo ?? tipo;
  // Os parâmetros só valem na chegada; mantê-los reabriria o formulário ao recarregar a página.
  useEffect(() => { if (params.size) setParams({}, { replace: true }); }, [params, setParams]);
  const busca = useDeferredValue(filtros.busca);

  const { data: categorias = [] } = useCategorias(tipo, true);
  const { data: contas = [] } = useContas(true);

  const consulta = { tipo, inicio: periodo.inicio, fim: periodo.fim, ...filtros, busca, pagina, limite: 20 };
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['movimentacoes', consulta],
    queryFn: ({ signal }) => api.get(`/movimentacoes${qs(consulta)}`, { signal }),
    placeholderData: keepPreviousData,
  });

  const setFiltro = (k) => (e) => { setFiltros((f) => ({ ...f, [k]: e.target.value })); setPagina(1); };
  const filtrosAtivos = Object.values(filtros).filter(Boolean).length;
  const limparFiltros = () => { setFiltros(SEM_FILTROS); setPagina(1); };
  const foraDoPeriodo = (data) => periodo.inicio && (data < periodo.inicio || data > periodo.fim);
  const closeModal = () => setModal(null);

  const salvar = useApiMutation(
    ({ id, ...dados }) => (id ? api.put(`/movimentacoes/${id}`, dados) : api.post('/movimentacoes', dados)),
    {
      success: (_d, v) => `${TEXTOS[v.tipo].titulo.slice(0, -1)} ${v.id ? 'atualizada' : 'cadastrada'}${foraDoPeriodo(v.data) ? ` em ${formatMonthLong(v.data).toLowerCase()}` : ''}.`,
      onSuccess: (_d, v) => {
        closeModal();
        // Leva a lista até o mês do lançamento; senão ele parece não ter sido salvo.
        if (foraDoPeriodo(v.data)) { setPeriodo(periodoDoMes(v.data.slice(0, 7))); setPagina(1); }
      },
    },
  );
  const alterarStatus = useApiMutation(
    ({ id, status }) => api.patch(`/movimentacoes/${id}/status`, { status, dataEfetivacao: status === 'efetivada' ? hoje() : null }),
    { success: (_d, v) => (v.status === 'efetivada' ? `${TEXTOS[v.tipo].titulo.slice(0, -1)} marcada como ${TEXTOS[v.tipo].efetivada.toLowerCase()}.` : 'Movimentação voltou para pendente.') },
  );

  return (
    <>
      <PageHeader title={t.titulo} subtitle={data && <>{descreverPeriodo(periodo)} · {data.total} {data.total === 1 ? 'lançamento' : 'lançamentos'} · {tipo
        ? <>total <Money value={data.somaValor} className={tipo === 'receita' ? 'text-pos' : 'text-neg'} /></>
        : <>resultado <Money value={data.resultado} signed /></>}</>}>
        {(tipo ? [tipo] : ['despesa', 'receita']).map((k) => (
          <button key={k} type="button" className={`btn btn--${tipo ? 'primary' : k}`} onClick={() => setModal({ tipo: k })}>
            <Icon name="plus" size={18} /> {TEXTOS[k].nova}
          </button>
        ))}
      </PageHeader>

      <div className={`card filters ${filtrosAbertos ? 'filters--open' : ''}`}>
        <PeriodFilter permiteTudo value={periodo} onChange={(p) => { setPeriodo(p); setPagina(1); }} />
        <button type="button" className="btn btn--ghost filters__toggle" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos((a) => !a)}>
          <Icon name="filter" size={18} /> Filtros{filtrosAtivos > 0 && ` (${filtrosAtivos})`}
        </button>
        <select aria-label="Status" value={filtros.status} onChange={setFiltro('status')}>
          <option value="">Todos os status</option>
          <option value="pendente">Pendentes</option>
          <option value="efetivada">{{ receita: 'Recebidas', despesa: 'Pagas' }[tipo] ?? 'Pagas ou recebidas'}</option>
          {tipo !== 'receita' && <option value="vencida">Vencidas</option>}
        </select>
        <select aria-label="Categoria" value={filtros.categoriaId} onChange={setFiltro('categoriaId')}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}{!tipo && ` (${c.tipo})`}</option>)}
        </select>
        <select aria-label="Conta" value={filtros.contaId} onChange={setFiltro('contaId')}>
          <option value="">Todas as contas</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <div className="search">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Buscar descrição" aria-label="Buscar" value={filtros.busca} onChange={setFiltro('busca')} />
        </div>
        {filtrosAtivos > 0 && <button type="button" className="btn btn--ghost filters__clear" onClick={limparFiltros}>Limpar filtros</button>}
      </div>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && !data.itens.length && (
        <EmptyState icon={tipo ?? 'search'} title={`Nenhuma ${t.singular} encontrada`}
          action={filtrosAtivos > 0
            ? <button type="button" className="btn btn--ghost" onClick={limparFiltros}>Limpar filtros</button>
            : tipo && <button type="button" className="btn btn--primary" onClick={() => setModal({ tipo })}>{t.nova}</button>}>
          {filtrosAtivos > 0 ? 'Nenhum lançamento combina com os filtros escolhidos.' : 'Mude o período para ver outros meses ou cadastre um lançamento.'}
        </EmptyState>
      )}
      {data?.itens.length > 0 && (
        <div className={`card card--flush ${isFetching ? 'is-fetching' : ''}`}>
          <table className="table table--responsive">
            <thead>
              <tr>
                <th>Descrição</th>
                <th>{t.data}</th>
                <th>Status</th>
                <th className="num">Valor</th>
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {data.itens.map((m) => (
                <tr key={m.id} className={m.vencida ? 'row--danger' : m.vence_em_breve ? 'row--warn' : ''}>
                  <td data-label="Descrição">
                    <strong className="truncate">{m.descricao}</strong>
                    <small className="muted block"><CategoryDot color={m.categoria_cor} /> {m.categoria_nome} · {m.conta_nome}</small>
                    {m.observacoes && <small className="muted block truncate">{m.observacoes}</small>}
                  </td>
                  <td data-label={t.data}>
                    {formatDate(m.data)}
                    {m.data_efetivacao && m.data_efetivacao !== m.data && (
                      <small className="muted block">{TEXTOS[m.tipo].efetivada} em {formatDate(m.data_efetivacao)}</small>
                    )}
                  </td>
                  <td data-label="Status"><StatusBadge mov={m} t={TEXTOS[m.tipo]} /></td>
                  <td data-label="Valor" className="num"><Money value={!tipo && m.tipo === 'despesa' ? -m.valor : m.valor} className={m.tipo === 'receita' ? 'text-pos' : 'text-neg'} /></td>
                  <td className="actions">
                    {m.status === 'pendente' ? (
                      <button type="button" className="btn btn--ghost btn--sm" title={TEXTOS[m.tipo].efetivar} aria-label={`${TEXTOS[m.tipo].acao}: ${m.descricao}`}
                        disabled={alterarStatus.isPending}
                        onClick={() => alterarStatus.mutate({ id: m.id, status: 'efetivada', tipo: m.tipo })}>
                        <Icon name="check" size={16} /> {TEXTOS[m.tipo].acao}
                      </button>
                    ) : (
                      <button type="button" className="btn-icon" title="Voltar para pendente" aria-label="Voltar para pendente"
                        onClick={() => alterarStatus.mutate({ id: m.id, status: 'pendente', tipo: m.tipo })}>
                        <Icon name="undo" size={18} />
                      </button>
                    )}
                    <button type="button" className="btn-icon" title="Editar" aria-label="Editar" onClick={() => setModal({ mov: m })}>
                      <Icon name="edit" size={18} />
                    </button>
                    {m.conta_fixa_ativa ? (
                      <Link to="/contas-fixas" className="btn-icon" title="Ver em Contas fixas" aria-label="Ver em Contas fixas">
                        <Icon name="calendar" size={18} />
                      </Link>
                    ) : (
                      <button type="button" className="btn-icon btn-icon--danger" title="Excluir" aria-label="Excluir" onClick={() => onExcluir(m)}>
                        <Icon name="trash" size={18} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pagina={pagina} limite={data.limite} total={data.total} onChange={setPagina} />
        </div>
      )}

      <Modal open={!!modal} title={modal?.mov ? `Editar ${tipoModal}` : TEXTOS[tipoModal]?.nova} onClose={closeModal}>
        {modal && (
          <MovimentacaoForm
            key={modal.mov?.id ?? 'nova'}
            tipo={tipoModal}
            inicial={modal.mov}
            saving={salvar.isPending}
            onCancel={closeModal}
            onSubmit={(dados) => salvar.mutate({ id: modal.mov?.id, ...dados, tipo: tipoModal })}
          />
        )}
      </Modal>
    </>
  );
}
