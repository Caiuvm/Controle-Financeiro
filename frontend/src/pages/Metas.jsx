import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useConfirm } from '../components/ConfirmDialog';
import { useAbrirNovo } from '../hooks/useAbrirNovo';
import { useForm } from '../hooks/useForm';
import { formatDate, formatPercent, parseMoneyInput, toMoneyInput } from '../utils/format';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field, { MoneyInput } from '../components/Field';
import { PageHeader, Money, Progress, Badge, EmptyState, ErrorState, PageLoader } from '../components/ui';

function MetaForm({ inicial, onSubmit, onCancel, saving }) {
  const { values, onChange } = useForm({
    nome: inicial?.nome ?? '', valorAlvo: toMoneyInput(inicial?.valor_alvo), valorAcumulado: toMoneyInput(inicial?.valor_acumulado ?? '0'),
    dataPrevista: inicial?.data_prevista ?? '', descricao: inicial?.descricao ?? '',
  });
  const submit = (e) => {
    e.preventDefault();
    onSubmit({
      ...values,
      valorAlvo: parseMoneyInput(values.valorAlvo),
      valorAcumulado: parseMoneyInput(values.valorAcumulado) || '0',
      dataPrevista: values.dataPrevista || null,
      descricao: values.descricao || null,
    });
  };
  return (
    <form className="form" onSubmit={submit}>
      <Field label="Nome da meta">{(id) => <input id={id} name="nome" required maxLength={80} value={values.nome} onChange={onChange} placeholder="Ex.: Reserva de emergência" autoFocus />}</Field>
      <div className="form-row">
        <Field label="Valor desejado">{(id) => <MoneyInput id={id} name="valorAlvo" required value={values.valorAlvo} onChange={onChange} />}</Field>
        <Field label="Valor já acumulado">{(id) => <MoneyInput id={id} name="valorAcumulado" value={values.valorAcumulado} onChange={onChange} />}</Field>
      </div>
      <Field label="Data prevista para conclusão">{(id) => <input id={id} type="date" name="dataPrevista" value={values.dataPrevista} onChange={onChange} />}</Field>
      <Field label="Descrição (opcional)">{(id) => <textarea id={id} name="descricao" rows={2} maxLength={255} value={values.descricao} onChange={onChange} />}</Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Salvar</button>
      </div>
    </form>
  );
}

function AporteForm({ meta, onSubmit, onCancel, saving }) {
  const [valor, setValor] = useState('');
  const [modo, setModo] = useState('aporte');
  const submit = (e) => {
    e.preventDefault();
    const v = parseMoneyInput(valor);
    if (!(Number(v) > 0)) return;
    onSubmit({ valor: modo === 'resgate' ? `-${v}` : v });
  };
  return (
    <form className="form" onSubmit={submit}>
      <p className="muted">Acumulado atual: <Money value={meta.valor_acumulado} /> de <Money value={meta.valor_alvo} /></p>
      <div className="segmented" role="radiogroup" aria-label="Tipo de operação">
        {['aporte', 'resgate'].map((m) => (
          <button key={m} type="button" role="radio" aria-checked={modo === m} className={modo === m ? 'is-active' : ''} onClick={() => setModo(m)}>
            {m === 'aporte' ? 'Adicionar' : 'Resgatar'}
          </button>
        ))}
      </div>
      <Field label="Valor">{(id) => <MoneyInput id={id} required value={valor} onChange={(e) => setValor(e.target.value)} autoFocus />}</Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Confirmar</button>
      </div>
    </form>
  );
}

export default function Metas() {
  const confirm = useConfirm();
  const [modal, setModal] = useState(useAbrirNovo() ? { tipo: 'meta' } : null); // { tipo: 'meta'|'aporte', meta? }
  const close = () => setModal(null);
  const { data = [], isLoading, error, refetch } = useQuery({ queryKey: ['metas'], queryFn: () => api.get('/metas') });

  const salvar = useApiMutation(({ id, ...d }) => (id ? api.put(`/metas/${id}`, d) : api.post('/metas', d)), { success: 'Meta salva.', onSuccess: close });
  const aportar = useApiMutation(({ id, valor }) => api.post(`/metas/${id}/aportes`, { valor }), {
    success: (m) => (m.concluida ? `Parabéns! Meta "${m.nome}" concluída. 🎉` : 'Valor acumulado atualizado.'), onSuccess: close,
  });
  const excluir = useApiMutation((id) => api.del(`/metas/${id}`), { success: 'Meta excluída.' });

  return (
    <>
      <PageHeader title="Metas financeiras" subtitle="Planeje e acompanhe seus objetivos.">
        <button type="button" className="btn btn--primary" onClick={() => setModal({ tipo: 'meta' })}><Icon name="plus" size={18} /> Nova meta</button>
      </PageHeader>
      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {!isLoading && !data.length && (
        <EmptyState icon="target" title="Nenhuma meta cadastrada"
          action={<button type="button" className="btn btn--primary" onClick={() => setModal({ tipo: 'meta' })}>Nova meta</button>}>Exemplos: reserva de emergência, viagem, compra de um veículo.</EmptyState>
      )}
      <div className="grid grid--cards">
        {data.map((m) => (
          <article key={m.id} className="card goal">
            <div className="card__head">
              <h2 className="card__title">{m.nome}</h2>
              {m.concluida ? <Badge tone="ok">Concluída</Badge> : m.data_prevista && <Badge>Até {formatDate(m.data_prevista)}</Badge>}
            </div>
            {m.descricao && <p className="muted small">{m.descricao}</p>}
            <div className="goal__pct">{formatPercent(m.percentual)}</div>
            <Progress value={m.percentual} tone={m.concluida ? 'ok' : 'brand'} />
            <div className="budget__foot">
              <span><Money value={m.valor_acumulado} /> de <Money value={m.valor_alvo} /></span>
              {!m.concluida && <span>Faltam <Money value={m.valor_restante} /></span>}
            </div>
            <div className="card__actions">
              <button type="button" className="btn btn--primary btn--sm" onClick={() => setModal({ tipo: 'aporte', meta: m })}>
                <Icon name="plus" size={16} /> Atualizar valor
              </button>
              <button type="button" className="btn-icon" aria-label="Editar meta" onClick={() => setModal({ tipo: 'meta', meta: m })}><Icon name="edit" size={16} /></button>
              <button type="button" className="btn-icon btn-icon--danger" aria-label="Excluir meta"
                onClick={async () => (await confirm({ title: 'Excluir meta', message: `Excluir a meta "${m.nome}"?`, confirmText: 'Excluir', danger: true })) && excluir.mutate(m.id)}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>

      <Modal open={modal?.tipo === 'meta'} title={modal?.meta ? 'Editar meta' : 'Nova meta'} onClose={close}>
        {modal?.tipo === 'meta' && (
          <MetaForm key={modal.meta?.id ?? 'nova'} inicial={modal.meta} saving={salvar.isPending} onCancel={close}
            onSubmit={(d) => salvar.mutate({ id: modal.meta?.id, ...d })} />
        )}
      </Modal>
      <Modal open={modal?.tipo === 'aporte'} title={`Atualizar "${modal?.meta?.nome ?? ''}"`} onClose={close} size="sm">
        {modal?.tipo === 'aporte' && (
          <AporteForm meta={modal.meta} saving={aportar.isPending} onCancel={close} onSubmit={(d) => aportar.mutate({ id: modal.meta.id, ...d })} />
        )}
      </Modal>
    </>
  );
}
