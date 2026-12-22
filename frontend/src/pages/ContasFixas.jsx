import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { contaUnica, useCategorias, useContas } from '../hooks/useLookups';
import { useConfirm } from '../components/ConfirmDialog';
import { useForm } from '../hooks/useForm';
import { formatDate, formatMoney, formatMonth, formatMonthLong, parseMoneyInput, toMoneyInput } from '../utils/format';
import { addMonths, hoje } from '../utils/dates';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import Field, { MoneyInput } from '../components/Field';
import { PageHeader, Money, Progress, Badge, CategoryDot, EmptyState, ErrorState, PageLoader } from '../components/ui';

const MAX_PARCELAS = 420;
const PARCELAS_NO_CARTAO = 6;

const TEXTOS = {
  despesa: {
    titulo: 'Despesas fixas', nova: 'Nova despesa fixa', exemplo: 'Ex.: Faculdade', data: 'Vencimento da próxima parcela', conta: 'Conta de pagamento', dia: 'Dia do vencimento',
    acao: 'Paguei', feita: 'Paga', feitas: 'pagas', prevista: 'Vence', atrasada: 'Venceu', marcada: 'Marcada como paga.',
  },
  receita: {
    titulo: 'Receitas fixas', nova: 'Nova receita fixa', exemplo: 'Ex.: Salário', data: 'Data do próximo recebimento', conta: 'Conta de destino', dia: 'Dia do recebimento',
    acao: 'Recebi', feita: 'Recebida', feitas: 'recebidas', prevista: 'Prevista para', atrasada: 'Era prevista para', marcada: 'Marcada como recebida.',
  },
};

function ContaFixaForm({ tipo, onSubmit, onCancel, saving }) {
  const { data: contas = [] } = useContas();
  const [erro, setErro] = useState('');
  // Salário costuma não ter fim; faculdade e financiamento têm.
  const { values, onChange } = useForm({
    semPrazo: tipo === 'receita', nome: '', valor: '', totalParcelas: '', parcelasAnteriores: '0', primeiroVencimento: hoje(), categoriaId: '', contaId: '',
  });

  const t = TEXTOS[tipo];
  const { data: categorias = [] } = useCategorias(tipo);
  const contaId = values.contaId || contaUnica(contas);

  const valor = parseMoneyInput(values.valor);
  const total = Number(values.totalParcelas);
  const anteriores = Number(values.parcelasAnteriores);
  const faltam = total - anteriores;
  const mostrarResumo = !values.semPrazo && Number.isInteger(total) && total <= MAX_PARCELAS && Number.isInteger(anteriores) && anteriores >= 0
    && faltam > 0 && Number(valor) > 0 && values.primeiroVencimento;

  const submit = (e) => {
    e.preventDefault();
    if (!(Number(valor) > 0)) return setErro('Informe um valor maior que zero.');
    if (!values.semPrazo && anteriores >= total) return setErro('As parcelas já pagas devem ser menos que o total.');
    setErro('');
    const { semPrazo, ...dados } = values;
    onSubmit({ ...dados, tipo, contaId, valor, totalParcelas: semPrazo ? null : total, parcelasAnteriores: semPrazo ? 0 : anteriores });
  };

  return (
    <form className="form" onSubmit={submit}>
      {erro && <div className="alert alert--error" role="alert">{erro}</div>}
      <Field label="Nome">
        {(id) => <input id={id} name="nome" required maxLength={100} value={values.nome} onChange={onChange} placeholder={t.exemplo} autoFocus />}
      </Field>
      <div className="form-row">
        <Field label="Valor por mês">
          {(id) => <MoneyInput id={id} name="valor" required value={values.valor} onChange={onChange} />}
        </Field>
        <Field label={t.data}>
          {(id) => <input id={id} type="date" name="primeiroVencimento" required value={values.primeiroVencimento} onChange={onChange} />}
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" name="semPrazo" checked={values.semPrazo} onChange={onChange} />
        <span>Sem data para acabar</span>
      </label>
      {values.semPrazo ? (
        <p className="muted small">Os próximos 12 meses são lançados agora e os seguintes vão sendo acrescentados sozinhos.</p>
      ) : (
        <div className="form-row">
          <Field label="Total de meses" hint={`Conte também os meses já ${tipo === 'receita' ? 'recebidos' : 'pagos'}.`}>
            {(id) => <input id={id} type="number" name="totalParcelas" required min={1} max={MAX_PARCELAS} step={1} value={values.totalParcelas} onChange={onChange} placeholder="Ex.: 36" />}
          </Field>
          <Field label={`Parcelas já ${t.feitas}`} hint="Contam no progresso, mas não mudam o saldo.">
            {(id) => <input id={id} type="number" name="parcelasAnteriores" required min={0} max={MAX_PARCELAS - 1} step={1} value={values.parcelasAnteriores} onChange={onChange} />}
          </Field>
        </div>
      )}
      <div className="form-row">
        <Field label="Categoria">
          {(id) => (
            <select id={id} name="categoriaId" required value={values.categoriaId} onChange={onChange}>
              <option value="" disabled>Selecione</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
        <Field label={t.conta}>
          {(id) => (
            <select id={id} name="contaId" required value={contaId} onChange={onChange}>
              <option value="" disabled>Selecione</option>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
      </div>
      {mostrarResumo && (
        <p className="muted small">
          {faltam === 1 ? 'Falta 1 parcela' : `Faltam ${faltam} parcelas`} de {formatMoney(valor)}, terminando
          em {formatMonthLong(addMonths(values.primeiroVencimento.slice(0, 7), faltam - 1)).toLowerCase()}.
        </p>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
      </div>
    </form>
  );
}

/** Edição: tudo o que muda vale para os lançamentos pendentes de hoje em diante. */
function EditarContaFixaForm({ fixa, onSubmit, onCancel, saving }) {
  const t = TEXTOS[fixa.tipo];
  const semPrazo = fixa.total_parcelas === null;
  const [erro, setErro] = useState('');
  const { data: categorias = [] } = useCategorias(fixa.tipo, true);
  const { data: contas = [] } = useContas(true);
  const { values, onChange } = useForm({
    nome: fixa.nome, valor: toMoneyInput(fixa.valor), diaVencimento: String(fixa.dia_vencimento),
    totalParcelas: String(fixa.total_parcelas ?? ''), categoriaId: fixa.categoria_id, contaId: fixa.conta_id,
  });
  // Itens inativos só aparecem se já forem os desta conta fixa.
  const opcoes = (itens, atual) => itens.filter((i) => i.ativa || i.id === atual);

  const submit = (e) => {
    e.preventDefault();
    const valor = parseMoneyInput(values.valor);
    if (!(Number(valor) > 0)) return setErro('Informe um valor maior que zero.');
    setErro('');
    onSubmit({
      ...values, valor, diaVencimento: Number(values.diaVencimento), totalParcelas: semPrazo ? null : Number(values.totalParcelas),
    });
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="alert alert--info">
        As mudanças valem de hoje em diante. O que já foi {fixa.tipo === 'receita' ? 'recebido' : 'pago'} ou está atrasado continua como está.
      </div>
      {erro && <div className="alert alert--error" role="alert">{erro}</div>}
      <Field label="Nome">
        {(id) => <input id={id} name="nome" required maxLength={100} value={values.nome} onChange={onChange} />}
      </Field>
      <div className="form-row">
        <Field label="Valor por mês">
          {(id) => <MoneyInput id={id} name="valor" required value={values.valor} onChange={onChange} />}
        </Field>
        <Field label={t.dia} hint={Number(values.diaVencimento) > 28 ? 'Nos meses mais curtos, será o último dia.' : undefined}>
          {(id) => <input id={id} type="number" name="diaVencimento" required min={1} max={31} step={1} value={values.diaVencimento} onChange={onChange} />}
        </Field>
      </div>
      {!semPrazo && (
        <Field label="Total de meses" hint={`Já ${t.feitas}: ${fixa.parcelas_pagas}.`}>
          {(id) => <input id={id} type="number" name="totalParcelas" required min={1} max={MAX_PARCELAS} step={1} value={values.totalParcelas} onChange={onChange} />}
        </Field>
      )}
      <div className="form-row">
        <Field label="Categoria">
          {(id) => (
            <select id={id} name="categoriaId" required value={values.categoriaId} onChange={onChange}>
              {opcoes(categorias, fixa.categoria_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
        <Field label={t.conta}>
          {(id) => (
            <select id={id} name="contaId" required value={values.contaId} onChange={onChange}>
              {opcoes(contas, fixa.conta_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          )}
        </Field>
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn--primary" disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
      </div>
    </form>
  );
}

/** Caixinhas "Paguei" / "Recebi", uma por mês. */
function Parcelas({ fixa, itens, pagar }) {
  const t = TEXTOS[fixa.tipo];
  return (
    <div className="installments">
      {itens.map((p) => {
        const salvando = pagar.isPending && pagar.variables.id === p.id;
        const paga = salvando ? pagar.variables.paga : p.status === 'efetivada';
        const detalhe = paga
          ? (p.data_efetivacao ? `${t.feita} em ${formatDate(p.data_efetivacao)}` : t.feita)
          : `${p.vencida ? t.atrasada : t.prevista}${fixa.tipo === 'despesa' ? ' em' : ''} ${formatDate(p.data)}`;
        return (
          <label key={p.id} title={detalhe}
            className={`installment ${paga ? 'is-paid' : p.vencida ? 'is-late' : ''}`}>
            <input type="checkbox" checked={paga} disabled={pagar.isPending}
              aria-label={`${t.acao} ${fixa.nome}, ${formatMonth(p.data)}. ${detalhe}.`}
              onChange={(e) => pagar.mutate({ id: p.id, paga: e.target.checked, tipo: fixa.tipo })} />
            <span>{formatMonth(p.data)}</span>
          </label>
        );
      })}
    </div>
  );
}

/** Janela em torno da próxima parcela a pagar, deixando à vista as últimas pagas. */
function parcelasEmDestaque(parcelas) {
  const proxima = parcelas.findIndex((p) => p.status === 'pendente');
  const alvo = proxima === -1 ? parcelas.length : proxima - 2;
  const inicio = Math.max(0, Math.min(alvo, parcelas.length - PARCELAS_NO_CARTAO));
  return parcelas.slice(inicio, inicio + PARCELAS_NO_CARTAO);
}

const SITUACAO = { concluida: ['ok', 'Concluída'], encerrada: ['neutral', 'Encerrada'] };

function CartaoContaFixa({ fixa: f, pagar, onVerTodas, onEditar, onEncerrar, onExcluir }) {
  const atrasadas = f.parcelas.filter((p) => p.vencida).length;
  const temPagas = f.parcelas.some((p) => p.status === 'efetivada');
  const [tone, label] = SITUACAO[f.situacao]
    ?? (atrasadas ? ['danger', atrasadas === 1 ? '1 atrasada' : `${atrasadas} atrasadas`] : ['ok', 'Em dia']);
  const ultima = f.parcelas.at(-1);
  const semPrazo = f.total_parcelas === null;
  const t = TEXTOS[f.tipo];
  return (
    <article className={`card ${f.situacao === 'encerrada' ? 'is-inactive' : ''}`}>
      <div className="card__head">
        <h2 className="card__title"><CategoryDot color={f.categoria_cor} /> {f.nome}</h2>
        <Badge tone={tone}>{label}</Badge>
      </div>
      <p className="muted small">{f.categoria_nome} · {f.conta_nome}</p>
      <div className="budget__values"><Money value={f.valor} /> <span className="muted small">por mês</span></div>
      {!semPrazo && <Progress value={(f.parcelas_pagas / f.total_parcelas) * 100} tone="brand" />}
      <div className="budget__foot">
        <span>{semPrazo ? f.parcelas_pagas : `${f.parcelas_pagas} de ${f.total_parcelas}`} {f.parcelas_pagas === 1 ? t.feita.toLowerCase() : t.feitas} (<Money value={f.valor_pago} />)</span>
        {f.situacao === 'ativa' && semPrazo && <span>Sem data para acabar</span>}
        {f.situacao === 'ativa' && !semPrazo && <span>Faltam <Money value={f.valor_restante} /></span>}
        {f.situacao === 'ativa' && !semPrazo && ultima && <span>Termina em {formatMonth(ultima.data)}</span>}
        {f.situacao === 'encerrada' && <span>Encerrada em {formatDate(f.encerrada_em)}</span>}
      </div>
      <Parcelas fixa={f} itens={parcelasEmDestaque(f.parcelas)} pagar={pagar} />
      <div className="card__actions">
        {f.parcelas.length > PARCELAS_NO_CARTAO && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onVerTodas}>{'Ver todos'}</button>
        )}
        {f.situacao === 'ativa' && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onEditar}><Icon name="edit" size={16} /> Editar</button>
        )}
        {f.situacao === 'ativa' && temPagas && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onEncerrar}><Icon name="power" size={16} /> Encerrar</button>
        )}
        {!temPagas && (
          <button type="button" className="btn-icon btn-icon--danger" title="Excluir" aria-label={`Excluir ${f.nome}`} onClick={onExcluir}>
            <Icon name="trash" size={16} />
          </button>
        )}
      </div>
    </article>
  );
}

export default function ContasFixas() {
  const confirm = useConfirm();
  const [modal, setModal] = useState(null); // null | 'despesa' | 'receita' (cadastro) | id da conta fixa com todas as parcelas abertas
  const [editandoId, setEditandoId] = useState(null);
  const close = () => setModal(null);
  const fecharEdicao = () => setEditandoId(null);
  const { data = [], isLoading, error, refetch } = useQuery({ queryKey: ['contas-fixas'], queryFn: () => api.get('/contas-fixas') });

  const criar = useApiMutation((d) => api.post('/contas-fixas', d), { success: (f) => `Conta fixa cadastrada. Os lançamentos já estão em ${f.tipo === 'receita' ? 'Receitas' : 'Despesas'}.`, onSuccess: close });
  const pagar = useApiMutation(
    ({ id, paga }) => api.patch(`/movimentacoes/${id}/status`, {
      status: paga ? 'efetivada' : 'pendente', dataEfetivacao: paga ? hoje() : null,
    }),
    { success: (_d, v) => (v.paga ? TEXTOS[v.tipo].marcada : 'Voltou para pendente.') },
  );
  const editar = useApiMutation(({ id, ...d }) => api.put(`/contas-fixas/${id}`, d), { success: 'Conta fixa atualizada.', onSuccess: fecharEdicao });
  const encerrar = useApiMutation((id) => api.post(`/contas-fixas/${id}/encerrar`), { success: 'Conta fixa encerrada.' });
  const excluir = useApiMutation((id) => api.del(`/contas-fixas/${id}`), { success: 'Conta fixa excluída.' });

  const onEncerrar = async (f) => {
    const pendentes = f.parcelas.filter((p) => p.status === 'pendente');
    const atrasadas = pendentes.filter((p) => p.vencida).length;
    const ok = await confirm({
      title: 'Encerrar conta fixa',
      message: `Encerrar "${f.nome}"? Os lançamentos pendentes (${pendentes.length}${atrasadas ? `, incluindo ${atrasadas} em atraso` : ''}) serão removidos e os já ${f.tipo === 'receita' ? 'recebidos' : 'pagos'} continuam no histórico. Não é possível reabrir.`,
      confirmText: 'Encerrar', danger: true,
    });
    if (ok) encerrar.mutate(f.id);
  };
  const onExcluir = async (f) => {
    const ok = await confirm({
      title: 'Excluir conta fixa', message: `Excluir "${f.nome}" e todos os seus lançamentos?`, confirmText: 'Excluir', danger: true,
    });
    if (ok) excluir.mutate(f.id);
  };

  const ativas = data.filter((f) => f.situacao === 'ativa');
  const finalizadas = data.filter((f) => f.situacao !== 'ativa');
  const porTipo = (tipo) => ativas.filter((f) => f.tipo === tipo);
  const totalMes = (tipo) => porTipo(tipo).reduce((s, f) => s + Number(f.valor), 0);
  const editando = data.find((f) => f.id === editandoId);
  const aberta = data.find((f) => f.id === modal);
  const cartao = (f) => (
    <CartaoContaFixa key={f.id} fixa={f} pagar={pagar} onVerTodas={() => setModal(f.id)} onEditar={() => setEditandoId(f.id)}
      onEncerrar={() => onEncerrar(f)} onExcluir={() => onExcluir(f)} />
  );

  const botoesNova = ['despesa', 'receita'].map((tipo) => (
    <button key={tipo} type="button" className={`btn btn--${tipo}`} onClick={() => setModal(tipo)}>
      <Icon name="plus" size={18} /> {TEXTOS[tipo].nova}
    </button>
  ));

  return (
    <>
      <PageHeader title="Contas fixas"
        subtitle="Receitas e despesas que se repetem todo mês.">
        {botoesNova}
      </PageHeader>

      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {!isLoading && !error && !data.length && (
        <EmptyState icon="calendar" title="Nenhuma conta fixa cadastrada">
          Cadastre uma vez e marque a caixinha a cada mês. Exemplos: salário, aluguel, faculdade, financiamento.
        </EmptyState>
      )}
      {['receita', 'despesa'].map((tipo) => porTipo(tipo).length > 0 && (
        <section key={tipo}>
          <h2 className="section-title">
            {TEXTOS[tipo].titulo} <span className="muted small">· <Money value={totalMes(tipo)} /> por mês</span>
          </h2>
          <div className="grid grid--cards">{porTipo(tipo).map(cartao)}</div>
        </section>
      ))}
      {finalizadas.length > 0 && (
        <>
          <h2 className="section-title">Finalizadas</h2>
          <div className="grid grid--cards">{finalizadas.map(cartao)}</div>
        </>
      )}

      <Modal open={!!TEXTOS[modal]} title={TEXTOS[modal]?.nova} onClose={close}>
        <ContaFixaForm tipo={modal} saving={criar.isPending} onCancel={close} onSubmit={(d) => criar.mutate(d)} />
      </Modal>
      <Modal open={!!editando} title={`Editar "${editando?.nome}"`} onClose={fecharEdicao}>
        {editando && (
          <EditarContaFixaForm key={editando.id} fixa={editando} saving={editar.isPending} onCancel={fecharEdicao}
            onSubmit={(d) => editar.mutate({ id: editando.id, ...d })} />
        )}
      </Modal>
      <Modal open={!!aberta} title={aberta?.nome} onClose={close}>
        {aberta && (
          <>
            <p className="muted small">
              {aberta.total_parcelas === null ? aberta.parcelas_pagas : `${aberta.parcelas_pagas} de ${aberta.total_parcelas}`} {aberta.parcelas_pagas === 1 ? TEXTOS[aberta.tipo].feita.toLowerCase() : TEXTOS[aberta.tipo].feitas}.
              {aberta.parcelas_anteriores > 0 && ` Antes do cadastro: ${aberta.parcelas_anteriores}, que não aparecem abaixo.`}
            </p>
            <Parcelas fixa={aberta} itens={aberta.parcelas} pagar={pagar} />
          </>
        )}
      </Modal>
    </>
  );
}
