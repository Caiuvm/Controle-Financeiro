import { useState } from 'react';
import Field, { MoneyInput } from '../components/Field';
import { useForm } from '../hooks/useForm';
import { useCategorias, useContas } from '../hooks/useLookups';
import { parseMoneyInput, toMoneyInput } from '../utils/format';
import { hoje } from '../utils/dates';

const LABELS = {
  receita: { data: 'Data de recebimento', efetivada: 'Recebida', efetivacao: 'Recebida em', conta: 'Conta de destino' },
  despesa: { data: 'Data de vencimento', efetivada: 'Paga', efetivacao: 'Data de pagamento', conta: 'Conta de origem' },
};

export default function MovimentacaoForm({ tipo, inicial, onSubmit, onCancel, saving }) {
  const l = LABELS[tipo];
  const { data: categorias = [] } = useCategorias(tipo, true);
  const { data: contas = [] } = useContas(true);
  const [erro, setErro] = useState('');
  const { values, onChange } = useForm({
    descricao: inicial?.descricao ?? '',
    valor: toMoneyInput(inicial?.valor),
    categoriaId: inicial?.categoria_id ?? '',
    contaId: inicial?.conta_id ?? '',
    data: inicial?.data ?? hoje(),
    status: inicial?.status ?? (tipo === 'receita' ? 'efetivada' : 'pendente'),
    dataEfetivacao: inicial?.data_efetivacao ?? hoje(),
    observacoes: inicial?.observacoes ?? '',
  });

  // Itens inativos só aparecem se já estiverem selecionados (edição de lançamentos antigos).
  const catOpts = categorias.filter((c) => c.ativa || c.id === values.categoriaId);
  const contaOpts = contas.filter((c) => c.ativa || c.id === values.contaId);

  const submit = (e) => {
    e.preventDefault();
    const valor = parseMoneyInput(values.valor);
    if (!(Number(valor) > 0)) return setErro('Informe um valor maior que zero.');
    setErro('');
    onSubmit({
      ...values,
      valor,
      dataEfetivacao: values.status === 'efetivada' ? values.dataEfetivacao : null,
      observacoes: values.observacoes || null,
    });
  };

  return (
    <form onSubmit={submit} className="form">
      {erro && <div className="alert alert--error" role="alert">{erro}</div>}
      <Field label="Descrição">
        {(id) => <input id={id} name="descricao" required maxLength={120} value={values.descricao} onChange={onChange} autoFocus />}
      </Field>
      <div className="form-row">
        <Field label="Valor">
          {(id) => <MoneyInput id={id} name="valor" required value={values.valor} onChange={onChange} />}
        </Field>
        <Field label={l.data}>
          {(id) => <input id={id} type="date" name="data" required value={values.data} onChange={onChange} />}
        </Field>
      </div>
      <div className="form-row">
        <Field label="Categoria">
          {(id) => (
            <select id={id} name="categoriaId" required value={values.categoriaId} onChange={onChange}>
              <option value="" disabled>Selecione</option>
              {catOpts.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
        <Field label={l.conta}>
          {(id) => (
            <select id={id} name="contaId" required value={values.contaId} onChange={onChange}>
              <option value="" disabled>Selecione</option>
              {contaOpts.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="form-row">
        <Field label="Status">
          {(id) => (
            <select id={id} name="status" value={values.status} onChange={onChange}>
              <option value="pendente">Pendente</option>
              <option value="efetivada">{l.efetivada}</option>
            </select>
          )}
        </Field>
        {values.status === 'efetivada' && (
          <Field label={l.efetivacao}>
            {(id) => <input id={id} type="date" name="dataEfetivacao" required value={values.dataEfetivacao} onChange={onChange} />}
          </Field>
        )}
      </div>
      <Field label="Observações (opcional)">
        {(id) => <textarea id={id} name="observacoes" rows={2} maxLength={500} value={values.observacoes} onChange={onChange} />}
      </Field>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
      </div>
    </form>
  );
}
