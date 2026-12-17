import { useDeferredValue, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useCategorias, useContas } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { formatDate } from '../utils/format';
import { hoje } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PeriodFilter, { periodoInicial } from '../components/PeriodFilter';
import { PageHeader, Money, Badge, CategoryDot, EmptyState, ErrorState, PageLoader, Pagination } from '../components/ui';
import MovimentacaoForm from './MovimentacaoForm';

const TEXTOS = {
  receita: { titulo: 'Receitas', singular: 'receita', nova: 'Nova receita', efetivar: 'Marcar como recebida', efetivada: 'Recebida' },
  despesa: { titulo: 'Despesas', singular: 'despesa', nova: 'Nova despesa', efetivar: 'Marcar como paga', efetivada: 'Paga' },
};

function StatusBadge({ mov, t }) {
  if (mov.status === 'efetivada') return <Badge tone="ok">{t.efetivada}</Badge>;
  if (mov.vencida) return <Badge tone="danger">Vencida</Badge>;
  if (mov.vence_em_breve) return <Badge tone="warn">Vence em breve</Badge>;
  return <Badge>Pendente</Badge>;
}

export default function Movimentacoes({ tipo }) {
  const t = TEXTOS[tipo];
  const confirm = useConfirm();
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [filtros, setFiltros] = useState({ status: '', categoriaId: '', contaId: '', busca: '' });
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState(null); // null | { mov?: object }
  const busca = useDeferredValue(filtros.busca);

  const { data: categorias = [] } = useCategorias(tipo, true);
  const { data: contas = [] } = useContas(true);

  const params = { tipo, inicio: periodo.inicio, fim: periodo.fim, ...filtros, busca, pagina, limite: 20 };
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['movimentacoes', params],
    queryFn: ({ signal }) => api.get(`/movimentacoes${qs(params)}`, { signal }),
    placeholderData: keepPreviousData,
  });

  const setFiltro = (k) => (e) => { setFiltros((f) => ({ ...f, [k]: e.target.value })); setPagina(1); };
  const closeModal = () => setModal(null);

  const salvar = useApiMutation(
    ({ id, ...dados }) => (id ? api.put(`/movimentacoes/${id}`, dados) : api.post('/movimentacoes', { ...dados, tipo })),
    { success: (_d, v) => (v.id ? `${t.titulo.slice(0, -1)} atualizada.` : `${t.titulo.slice(0, -1)} cadastrada.`), onSuccess: closeModal },
  );
  const alterarStatus = useApiMutation(
    ({ id, status }) => api.patch(`/movimentacoes/${id}/status`, { status, dataEfetivacao: status === 'efetivada' ? hoje() : null }),
    { success: (_d, v) => (v.status === 'efetivada' ? `${t.titulo.slice(0, -1)} marcada como ${t.efetivada.toLowerCase()}.` : 'Movimentação voltou para pendente.') },
  );
  const excluir = useApiMutation((id) => api.del(`/movimentacoes/${id}`), { success: 'Movimentação excluída.' });

  const onExcluir = async (mov) => {
    const ok = await confirm({
      title: `Excluir ${t.singular}`,
      message: `Excluir "${mov.descricao}"? ${mov.status === 'efetivada' ? 'O saldo da conta será recalculado.' : ''}`,
      confirmText: 'Excluir', danger: true,
    });
    if (ok) excluir.mutate(mov.id);
  };

  return (
    <>
      <PageHeader title={t.titulo} subtitle={data ? `${data.total} lançamento(s) no período` : undefined}>
        <button type="button" className="btn btn--primary" onClick={() => setModal({})}>
          <Icon name="plus" size={18} /> {t.nova}
        </button>
      </PageHeader>
      {data && (
        <p className="page-total">
          Total filtrado: <Money value={data.somaValor} className={tipo === 'receita' ? 'text-pos' : 'text-neg'} />
        </p>
      )}

      <div className="card filters">
        <PeriodFilter value={periodo} onChange={(p) => { setPeriodo(p); setPagina(1); }} />
        <select aria-label="Status" value={filtros.status} onChange={setFiltro('status')}>
          <option value="">Todos os status</option>
          <option value="pendente">Pendentes</option>
          <option value="efetivada">{tipo === 'receita' ? 'Recebidas' : 'Pagas'}</option>
          {tipo === 'despesa' && <option value="vencida">Vencidas</option>}
        </select>
        <select aria-label="Categoria" value={filtros.categoriaId} onChange={setFiltro('categoriaId')}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <select aria-label="Conta" value={filtros.contaId} onChange={setFiltro('contaId')}>
          <option value="">Todas as contas</option>
          {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <div className="search">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Buscar descrição" aria-label="Buscar" value={filtros.busca} onChange={setFiltro('busca')} />
        </div>
      </div>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && !data.itens.length && (
        <EmptyState icon={tipo} title={`Nenhuma ${t.singular} encontrada`}
          action={<button type="button" className="btn btn--primary" onClick={() => setModal({})}>{t.nova}</button>}>
          Ajuste os filtros ou cadastre uma nova {t.singular}.
        </EmptyState>
      )}
      {data?.itens.length > 0 && (
        <div className={`card card--flush ${isFetching ? 'is-fetching' : ''}`}>
          <table className="table table--responsive">
            <thead>
              <tr>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Conta</th>
                <th>{tipo === 'receita' ? 'Recebimento' : 'Vencimento'}</th>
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
                    {m.observacoes && <small className="muted block truncate">{m.observacoes}</small>}
                  </td>
                  <td data-label="Categoria"><span><CategoryDot color={m.categoria_cor} /> {m.categoria_nome}</span></td>
                  <td data-label="Conta">{m.conta_nome}</td>
                  <td data-label={tipo === 'receita' ? 'Recebimento' : 'Vencimento'}>
                    {formatDate(m.data)}
                    {m.data_efetivacao && m.data_efetivacao !== m.data && (
                      <small className="muted block">{t.efetivada} em {formatDate(m.data_efetivacao)}</small>
                    )}
                  </td>
                  <td data-label="Status"><StatusBadge mov={m} t={t} /></td>
                  <td data-label="Valor" className="num"><Money value={m.valor} className={tipo === 'receita' ? 'text-pos' : 'text-neg'} /></td>
                  <td className="actions">
                    {m.status === 'pendente' ? (
                      <button type="button" className="btn-icon btn-icon--ok" title={t.efetivar} aria-label={t.efetivar}
                        onClick={() => alterarStatus.mutate({ id: m.id, status: 'efetivada' })}>
                        <Icon name="check" size={18} />
                      </button>
                    ) : (
                      <button type="button" className="btn-icon" title="Voltar para pendente" aria-label="Voltar para pendente"
                        onClick={() => alterarStatus.mutate({ id: m.id, status: 'pendente' })}>
                        <Icon name="undo" size={18} />
                      </button>
                    )}
                    <button type="button" className="btn-icon" title="Editar" aria-label="Editar" onClick={() => setModal({ mov: m })}>
                      <Icon name="edit" size={18} />
                    </button>
                    <button type="button" className="btn-icon btn-icon--danger" title="Excluir" aria-label="Excluir" onClick={() => onExcluir(m)}>
                      <Icon name="trash" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pagina={pagina} limite={data.limite} total={data.total} onChange={setPagina} />
        </div>
      )}

      <Modal open={!!modal} title={modal?.mov ? `Editar ${t.singular}` : t.nova} onClose={closeModal}>
        {modal && (
          <MovimentacaoForm
            key={modal.mov?.id ?? 'nova'}
            tipo={tipo}
            inicial={modal.mov}
            saving={salvar.isPending}
            onCancel={closeModal}
            onSubmit={(dados) => salvar.mutate({ id: modal.mov?.id, ...dados })}
          />
        )}
      </Modal>
    </>
  );
}
