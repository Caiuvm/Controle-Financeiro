import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useContas } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { useForm } from '../hooks/useForm';
import { formatDate, parseMoneyInput } from '../utils/format';
import { hoje } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field, { MoneyInput } from '../components/Field';
import { PageHeader, Money, EmptyState, ErrorState, PageLoader, Pagination } from '../components/ui';

function TransferenciaForm({ contas, onSubmit, onCancel, saving }) {
  const [erro, setErro] = useState('');
  const { values, onChange } = useForm({
    contaOrigemId: contas[0]?.id ?? '', contaDestinoId: contas[1]?.id ?? '', valor: '', data: hoje(), descricao: '',
  });
  const origem = contas.find((c) => c.id === values.contaOrigemId);

  const submit = (e) => {
    e.preventDefault();
    if (values.contaOrigemId === values.contaDestinoId) return setErro('Escolha contas diferentes.');
    const valor = parseMoneyInput(values.valor);
    if (!(Number(valor) > 0)) return setErro('Informe um valor maior que zero.');
    onSubmit({ ...values, valor, descricao: values.descricao || null });
  };

  return (
    <form onSubmit={submit} className="form">
      {erro && <div className="alert alert--error" role="alert">{erro}</div>}
      <div className="form-row">
        <Field label="Conta de origem" hint={origem && <>Saldo atual: <Money value={origem.saldo} signed /></>}>
          {(id) => (
            <select id={id} name="contaOrigemId" value={values.contaOrigemId} onChange={onChange} required>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
        <Field label="Conta de destino">
          {(id) => (
            <select id={id} name="contaDestinoId" value={values.contaDestinoId} onChange={onChange} required>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="form-row">
        <Field label="Valor">{(id) => <MoneyInput id={id} name="valor" required value={values.valor} onChange={onChange} />}</Field>
        <Field label="Data">{(id) => <input id={id} type="date" name="data" required value={values.data} onChange={onChange} />}</Field>
      </div>
      <Field label="Descrição (opcional)">
        {(id) => <input id={id} name="descricao" maxLength={120} value={values.descricao} onChange={onChange} />}
      </Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>Transferir</button>
      </div>
    </form>
  );
}

export default function Transferencias() {
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [pagina, setPagina] = useState(1);
  const { data: contas = [] } = useContas();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['transferencias', pagina],
    queryFn: () => api.get(`/transferencias${qs({ pagina, limite: 20 })}`),
    placeholderData: keepPreviousData,
  });

  const criar = useApiMutation((d) => api.post('/transferencias', d), { success: 'Transferência realizada.', onSuccess: () => setOpen(false) });
  const excluir = useApiMutation((id) => api.del(`/transferencias/${id}`), { success: 'Transferência desfeita.' });

  const onExcluir = async (t) => {
    if (await confirm({ title: 'Desfazer transferência', message: 'Os saldos das duas contas serão restaurados.', confirmText: 'Desfazer', danger: true })) {
      excluir.mutate(t.id);
    }
  };

  return (
    <>
      <PageHeader title="Transferências" subtitle="Movimente valores entre suas contas. Transferências não contam como receitas ou despesas.">
        <button type="button" className="btn btn--primary" disabled={contas.length < 2} onClick={() => setOpen(true)}
          title={contas.length < 2 ? 'Cadastre ao menos duas contas ativas' : undefined}>
          <Icon name="repeat" size={18} /> Nova transferência
        </button>
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && !data.itens.length && (
        <EmptyState icon="repeat" title="Nenhuma transferência realizada"
          action={contas.length < 2 && <Link to="/contas" className="btn btn--primary">Cadastrar outra conta</Link>}>
          {contas.length < 2 ? 'Cadastre ao menos duas contas para transferir valores.' : 'Use o botão acima para transferir entre contas.'}
        </EmptyState>
      )}
      {data?.itens.length > 0 && (
        <div className="card card--flush">
          <table className="table table--responsive">
            <thead>
              <tr><th>Data</th><th>Origem</th><th>Destino</th><th>Descrição</th><th className="num">Valor</th><th><span className="sr-only">Ações</span></th></tr>
            </thead>
            <tbody>
              {data.itens.map((t) => (
                <tr key={t.id}>
                  <td data-label="Data">{formatDate(t.data)}</td>
                  <td data-label="Origem">{t.conta_origem_nome}</td>
                  <td data-label="Destino">{t.conta_destino_nome}</td>
                  <td data-label="Descrição">{t.descricao ?? '—'}</td>
                  <td data-label="Valor" className="num"><Money value={t.valor} /></td>
                  <td className="actions">
                    <button type="button" className="btn-icon btn-icon--danger" aria-label="Desfazer transferência" title="Desfazer" onClick={() => onExcluir(t)}>
                      <Icon name="undo" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination pagina={pagina} limite={data.limite} total={data.total} onChange={setPagina} />
        </div>
      )}

      <Modal open={open} title="Nova transferência" onClose={() => setOpen(false)}>
        {open && <TransferenciaForm contas={contas} saving={criar.isPending} onCancel={() => setOpen(false)} onSubmit={(d) => criar.mutate(d)} />}
      </Modal>
    </>
  );
}
