import { useState } from 'react';
import { useApiMutation } from '../hooks/useApiMutation';
import { useContas } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { useAbrirNovo } from '../hooks/useAbrirNovo';
import { useForm } from '../hooks/useForm';
import { api } from '../api/client';
import { TIPOS_CONTA, formatDate, parseMoneyInput, toMoneyInput } from '../utils/format';
import { hoje } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field, { MoneyInput } from '../components/Field';
import { PageHeader, Money, Badge, EmptyState, ErrorState, PageLoader } from '../components/ui';

function ContaForm({ inicial, onSubmit, onCancel, saving }) {
  const { values, onChange } = useForm({
    nome: inicial?.nome ?? '',
    tipo: inicial?.tipo ?? 'corrente',
    saldoInicial: toMoneyInput(inicial?.saldo_inicial ?? '0'),
    dataAbertura: inicial?.data_abertura ?? hoje(),
    descricao: inicial?.descricao ?? '',
  });
  const submit = (e) => {
    e.preventDefault();
    onSubmit({ ...values, saldoInicial: parseMoneyInput(values.saldoInicial) || '0', descricao: values.descricao || null });
  };
  return (
    <form onSubmit={submit} className="form">
      <Field label="Nome da conta">
        {(id) => <input id={id} name="nome" required maxLength={80} value={values.nome} onChange={onChange} autoFocus />}
      </Field>
      <div className="form-row">
        <Field label="Tipo">
          {(id) => (
            <select id={id} name="tipo" value={values.tipo} onChange={onChange}>
              {Object.entries(TIPOS_CONTA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          )}
        </Field>
        <Field label="Data de abertura">
          {(id) => <input id={id} type="date" name="dataAbertura" required value={values.dataAbertura} onChange={onChange} />}
        </Field>
      </div>
      <Field label="Saldo inicial" hint="Use valor negativo para contas que começam no cheque especial.">
        {(id) => <MoneyInput id={id} name="saldoInicial" value={values.saldoInicial} onChange={onChange} />}
      </Field>
      <Field label="Descrição (opcional)">
        {(id) => <input id={id} name="descricao" maxLength={255} value={values.descricao} onChange={onChange} />}
      </Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Salvar</button>
      </div>
    </form>
  );
}

export default function Contas() {
  const confirm = useConfirm();
  const [modal, setModal] = useState(useAbrirNovo() ? {} : null);
  const { data: contas, isLoading, error, refetch } = useContas(true);
  const close = () => setModal(null);

  const salvar = useApiMutation(
    ({ id, ...d }) => (id ? api.put(`/contas/${id}`, d) : api.post('/contas', d)),
    { success: 'Conta salva.', onSuccess: close },
  );
  const status = useApiMutation(({ id, ativa }) => api.patch(`/contas/${id}/status`, { ativa }), {
    success: (_d, v) => (v.ativa ? 'Conta reativada.' : 'Conta desativada.'),
  });
  const excluir = useApiMutation((id) => api.del(`/contas/${id}`), { success: 'Conta excluída.' });

  const onExcluir = async (c) => {
    if (await confirm({ title: 'Excluir conta', message: `Excluir a conta "${c.nome}"? Contas com movimentações só podem ser desativadas.`, confirmText: 'Excluir', danger: true })) {
      excluir.mutate(c.id);
    }
  };

  const total = contas?.filter((c) => c.ativa).reduce((s, c) => s + Number(c.saldo), 0) ?? 0;

  return (
    <>
      <PageHeader title="Contas e carteiras" subtitle={contas && <>Saldo total das contas ativas: <Money value={total} signed /></>}>
        <button type="button" className="btn btn--primary" onClick={() => setModal({})}>
          <Icon name="plus" size={18} /> Nova conta
        </button>
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {contas && !contas.length && <EmptyState icon="wallet" title="Nenhuma conta cadastrada"
        action={<button type="button" className="btn btn--primary" onClick={() => setModal({})}>Nova conta</button>}>
        Cadastre onde seu dinheiro fica: banco, carteira, poupança.
      </EmptyState>}
      <div className="grid grid--cards">
        {contas?.map((c) => (
          <article key={c.id} className={`card account ${c.ativa ? '' : 'is-inactive'}`}>
            <div className="card__head">
              <div>
                <h2 className="card__title">{c.nome}</h2>
                <small className="muted">{TIPOS_CONTA[c.tipo]}</small>
              </div>
              {!c.ativa && <Badge>Inativa</Badge>}
            </div>
            <Money value={c.saldo} signed className="account__balance" />
            <dl className="meta">
              <div><dt>Saldo inicial</dt><dd><Money value={c.saldo_inicial} /></dd></div>
              <div><dt>Abertura</dt><dd>{formatDate(c.data_abertura)}</dd></div>
            </dl>
            {c.descricao && <p className="muted small">{c.descricao}</p>}
            <div className="card__actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setModal({ conta: c })}>
                <Icon name="edit" size={16} /> Editar
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => status.mutate({ id: c.id, ativa: !c.ativa })}>
                <Icon name="power" size={16} /> {c.ativa ? 'Desativar' : 'Reativar'}
              </button>
              <button type="button" className="btn-icon btn-icon--danger" aria-label="Excluir conta" onClick={() => onExcluir(c)}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>

      <Modal open={!!modal} title={modal?.conta ? 'Editar conta' : 'Nova conta'} onClose={close}>
        {modal && (
          <ContaForm key={modal.conta?.id ?? 'nova'} inicial={modal.conta} saving={salvar.isPending} onCancel={close}
            onSubmit={(d) => salvar.mutate({ id: modal.conta?.id, ...d })} />
        )}
      </Modal>
    </>
  );
}
