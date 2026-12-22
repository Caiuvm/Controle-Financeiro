import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useCategorias } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { useForm } from '../hooks/useForm';
import { formatMonthLong, formatPercent, parseMoneyInput, toMoneyInput } from '../utils/format';
import { addMonths, mesAtual } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field, { MoneyInput } from '../components/Field';
import { PageHeader, Money, Progress, Badge, CategoryDot, EmptyState, ErrorState, PageLoader } from '../components/ui';

const SITUACAO = { ok: ['ok', 'Dentro do limite'], alerta: ['warn', 'Atenção'], excedido: ['danger', 'Limite atingido'] };

function OrcamentoForm({ inicial, mes, usadas, onSubmit, onCancel, saving }) {
  const { data: categorias = [] } = useCategorias('despesa');
  const disponiveis = categorias.filter((c) => !usadas.includes(c.id) || c.id === inicial?.categoria_id);
  const { values, onChange } = useForm({ categoriaId: inicial?.categoria_id ?? '', valorLimite: toMoneyInput(inicial?.valor_limite) });
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...values, mes, valorLimite: parseMoneyInput(values.valorLimite) }); }}>
      <Field label="Categoria de despesa">
        {(id) => (
          <select id={id} name="categoriaId" required value={values.categoriaId} onChange={onChange} disabled={!!inicial}>
            <option value="" disabled>Selecione</option>
            {disponiveis.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        )}
      </Field>
      <Field label={`Limite para ${formatMonthLong(mes)}`}>
        {(id) => <MoneyInput id={id} name="valorLimite" required value={values.valorLimite} onChange={onChange} autoFocus />}
      </Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Salvar</button>
      </div>
    </form>
  );
}

export default function Orcamentos() {
  const confirm = useConfirm();
  const [mes, setMes] = useState(mesAtual);
  const [modal, setModal] = useState(null);
  const close = () => setModal(null);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['orcamentos', mes],
    queryFn: () => api.get(`/orcamentos${qs({ mes })}`),
  });

  const salvar = useApiMutation(
    ({ id, ...d }) => (id ? api.put(`/orcamentos/${id}`, { valorLimite: d.valorLimite }) : api.post('/orcamentos', d)),
    { success: 'Orçamento salvo.', onSuccess: close },
  );
  const excluir = useApiMutation((id) => api.del(`/orcamentos/${id}`), { success: 'Orçamento removido.' });
  const copiar = useApiMutation(() => api.post('/orcamentos/copiar', { de: addMonths(mes, -1), para: mes }), {
    success: (r) => (r.copiados ? `${r.copiados} orçamento(s) copiado(s) do mês anterior.` : 'Nada para copiar do mês anterior.'),
  });

  const totLimite = data.reduce((s, o) => s + Number(o.valor_limite), 0);
  const totUsado = data.reduce((s, o) => s + Number(o.utilizado), 0);

  return (
    <>
      <PageHeader title="Orçamentos" subtitle="Defina limites mensais de gastos por categoria.">
        <div className="month-nav">
          <button type="button" className="btn-icon" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}><Icon name="left" /></button>
          <strong>{formatMonthLong(mes)}</strong>
          <button type="button" className="btn-icon" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}><Icon name="right" /></button>
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => copiar.mutate()} disabled={copiar.isPending}>
          <Icon name="copy" size={18} /> Copiar mês anterior
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setModal({})}><Icon name="plus" size={18} /> Novo orçamento</button>
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {!isLoading && !data.length && (
        <EmptyState icon="pie" title="Nenhum orçamento neste mês"
          action={<button type="button" className="btn btn--primary" onClick={() => setModal({})}>Novo orçamento</button>}>Crie limites por categoria para acompanhar seus gastos.</EmptyState>
      )}
      {data.length > 0 && (
        <>
          <div className="card summary-bar">
            <div><small className="muted">Utilizado</small><Money value={totUsado} /></div>
            <div><small className="muted">Limite total</small><Money value={totLimite} /></div>
            <div><small className="muted">Restante</small><Money value={totLimite - totUsado} signed /></div>
            <Progress value={(totUsado / totLimite) * 100} />
          </div>
          <div className="grid grid--cards">
            {data.map((o) => {
              const [tone, label] = SITUACAO[o.situacao];
              return (
                <article key={o.id} className="card budget">
                  <div className="card__head">
                    <h2 className="card__title"><CategoryDot color={o.categoria_cor} /> {o.categoria_nome}</h2>
                    <Badge tone={tone}>{label}</Badge>
                  </div>
                  <div className="budget__values">
                    <Money value={o.utilizado} /> <span className="muted">de <Money value={o.valor_limite} /></span>
                  </div>
                  <Progress value={o.percentual} />
                  <div className="budget__foot">
                    <span>{formatPercent(o.percentual)} utilizado</span>
                    <span>{Number(o.restante) >= 0 ? <>Restam <Money value={o.restante} /></> : <>Excedeu <Money value={-o.restante} className="text-neg" /></>}</span>
                  </div>
                  <div className="card__actions">
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setModal({ orc: o })}><Icon name="edit" size={16} /> Editar</button>
                    <button type="button" className="btn-icon btn-icon--danger" aria-label="Remover orçamento"
                      onClick={async () => (await confirm({ title: 'Remover orçamento', message: `Remover o orçamento de ${o.categoria_nome}?`, confirmText: 'Remover', danger: true })) && excluir.mutate(o.id)}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <Modal open={!!modal} title={modal?.orc ? 'Editar orçamento' : 'Novo orçamento'} onClose={close} size="sm">
        {modal && (
          <OrcamentoForm key={modal.orc?.id ?? 'novo'} inicial={modal.orc} mes={mes} usadas={data.map((o) => o.categoria_id)}
            saving={salvar.isPending} onCancel={close} onSubmit={(d) => salvar.mutate({ id: modal.orc?.id, ...d })} />
        )}
      </Modal>
    </>
  );
}
