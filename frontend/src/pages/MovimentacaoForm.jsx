import { useState } from 'react';
import Field, { MoneyInput } from '../components/Field';
import { useForm } from '../hooks/useForm';
import { contaUnica, useCategorias, useContas } from '../hooks/useLookups';
import { parseMoneyInput, toMoneyInput } from '../utils/format';
import { hoje } from '../utils/dates';

const LABELS = {
  receita: { data: 'Data de recebimento', pergunta: 'Já recebeu?', efetivacao: 'Recebida em', conta: 'Conta de destino' },
  despesa: { data: 'Data de vencimento', pergunta: 'Já pagou?', efetivacao: 'Data de pagamento', conta: 'Conta de pagamento' },
};

export default function MovimentacaoForm({ tipo, inicial, onSubmit, onCancel, saving }) {
  const l = LABELS[tipo];
  const { data: categorias = [] } = useCategorias(tipo, true);
  const { data: contas = [] } = useContas(true);
  const [erro, setErro] = useState('');
  const { values, setValues, onChange, set } = useForm({
    descricao: inicial?.descricao ?? '',
    valor: toMoneyInput(inicial?.valor),
    categoriaId: inicial?.categoria_id ?? '',
    contaId: inicial?.conta_id ?? '',
    data: inicial?.data ?? hoje(),
    status: inicial?.status ?? (tipo === 'receita' ? 'efetivada' : 'pendente'),
    dataEfetivacao: inicial?.data_efetivacao ?? hoje(),
    observacoes: inicial?.observacoes ?? '',
  });

  const contaId = values.contaId || contaUnica(contas);
  // Receita futura ainda não foi recebida: não pode entrar no saldo de hoje. Vale até o usuário escolher.
  const [statusEscolhido, setStatusEscolhido] = useState(!!inicial);
  const [efetivacaoEscolhida, setEfetivacaoEscolhida] = useState(!!inicial);
  const mudarData = (e) => {
    const data = e.target.value;
    setValues((v) => ({
      ...v,
      data,
      status: statusEscolhido || tipo !== 'receita' || !data ? v.status : data > hoje() ? 'pendente' : 'efetivada',
      dataEfetivacao: efetivacaoEscolhida || !data ? v.dataEfetivacao : data > hoje() ? hoje() : data,
    }));
  };

  // Itens inativos só aparecem se já estiverem selecionados (edição de lançamentos antigos).
  const catOpts = categorias.filter((c) => c.ativa || c.id === values.categoriaId);
  const contaOpts = contas.filter((c) => c.ativa || c.id === contaId);

  const submit = (e) => {
    e.preventDefault();
    const valor = parseMoneyInput(values.valor);
    if (!(Number(valor) > 0)) return setErro('Informe um valor maior que zero.');
    setErro('');
    onSubmit({
      ...values,
      contaId,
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
          {(id) => <input id={id} type="date" name="data" required value={values.data} onChange={mudarData} />}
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
            <select id={id} name="contaId" required value={contaId} onChange={onChange}>
              <option value="" disabled>Selecione</option>
              {contaOpts.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="form-row">
        <Field label={l.pergunta}>
          <div className="segmented" role="radiogroup" aria-label={l.pergunta}>
            {[['pendente', 'Ainda não'], ['efetivada', 'Sim']].map(([status, label]) => (
              <button key={status} type="button" role="radio" aria-checked={values.status === status}
                className={values.status === status ? 'is-active' : ''}
                onClick={() => { set('status', status); setStatusEscolhido(true); }}>
                {label}
              </button>
            ))}
          </div>
        </Field>
        {values.status === 'efetivada' && (
          <Field label={l.efetivacao}>
            {(id) => <input id={id} type="date" name="dataEfetivacao" required value={values.dataEfetivacao} onChange={(e) => { onChange(e); setEfetivacaoEscolhida(true); }} />}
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
