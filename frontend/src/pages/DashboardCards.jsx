import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, download, qs } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { useExcluirMovimentacao } from '../hooks/useExcluirMovimentacao';
import { useToast } from '../contexts/ToastContext';
import { formatDate, formatMoneyCurto, formatMonthLong, TIPOS_CONTA } from '../utils/format';
import { mesAtual, mesDoPeriodo } from '../utils/dates';
import CategoryIcon, { IconTile } from '../components/CategoryIcon';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import { EmptyState, Money, Progress, Spinner } from '../components/ui';
import MovimentacaoForm from './MovimentacaoForm';

const diaMes = (iso) => formatDate(iso).slice(0, 5);

function Card({ titulo, link, children }) {
  return (
    <div className="card">
      <div className="card__head">
        <h2 className="card__title">{titulo}</h2>
        {link}
      </div>
      {children}
    </div>
  );
}

const FILTROS = [
  { tipo: '', label: 'Todas', rota: '/movimentacoes' },
  { tipo: 'receita', label: 'Receitas', rota: '/receitas' },
  { tipo: 'despesa', label: 'Despesas', rota: '/despesas' },
];

export function MovimentacoesRecentes({ itens, periodo }) {
  const toast = useToast();
  const onExcluir = useExcluirMovimentacao();
  const [tipo, setTipo] = useState('');
  const [editando, setEditando] = useState(null);
  const fechar = () => setEditando(null);
  const salvar = useApiMutation(({ id, ...d }) => api.put(`/movimentacoes/${id}`, d), {
    success: 'Movimentação atualizada.', onSuccess: fechar,
  });

  const datas = { inicio: periodo.inicio, fim: periodo.fim };
  const filtro = FILTROS.find((f) => f.tipo === tipo);
  const visiveis = itens.filter((m) => !tipo || m.tipo === tipo).slice(0, 5);
  const exportar = () => download(`/relatorios/exportar.csv${qs({ ...datas, tipo })}`, 'movimentacoes.csv')
    .catch((e) => toast.error(e.message));

  return (
    <div className="card">
      <div className="card__head card__head--wrap">
        <h2 className="card__title">Movimentações recentes</h2>
        <div className="card__tools">
          <div className="segmented segmented--sm" role="radiogroup" aria-label="Mostrar">
            {FILTROS.map((f) => (
              <button key={f.label} type="button" role="radio" aria-checked={tipo === f.tipo}
                className={tipo === f.tipo ? 'is-active' : ''} onClick={() => setTipo(f.tipo)}>
                {f.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={exportar} title="Baixar a planilha do período">
            <Icon name="download" size={16} /> Exportar
          </button>
        </div>
      </div>
      {visiveis.length ? (
        <ul className="list">
          {visiveis.map((m) => (
            <li key={m.id} className="list__item">
              <CategoryIcon nome={m.categoria_nome} cor={m.categoria_cor} />
              <div className="list__main">
                <span className="list__title">
                  <span className="truncate">{m.descricao}</span>
                  {m.conta_fixa_id && <span className="tag-mensal"><Icon name="repeat" size={11} /> Mensal</span>}
                </span>
                <small className="muted">
                  {m.categoria_nome} · {m.conta_nome} · {formatDate(m.data)}{m.status === 'pendente' && ' · pendente'}
                </small>
              </div>
              <Money value={m.tipo === 'despesa' ? -m.valor : m.valor} signed />
              <div className="list__actions">
                <button type="button" className="btn-icon" title="Editar" aria-label={`Editar ${m.descricao}`} onClick={() => setEditando(m)}>
                  <Icon name="edit" size={16} />
                </button>
                {m.conta_fixa_ativa ? (
                  <Link to="/contas-fixas" className="btn-icon" title="Ver em Contas fixas" aria-label={`Ver ${m.descricao} em Contas fixas`}>
                    <Icon name="calendar" size={16} />
                  </Link>
                ) : (
                  <button type="button" className="btn-icon btn-icon--danger" title="Excluir" aria-label={`Excluir ${m.descricao}`} onClick={() => onExcluir(m)}>
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon="search" title="Nenhuma movimentação no período">Mude o mês ou lance uma receita ou despesa.</EmptyState>
      )}
      <Link to={`${filtro.rota}${qs(datas)}`} className="card__more">
        Ver todas as {tipo ? filtro.label.toLowerCase() : 'movimentações'}
      </Link>

      <Modal open={!!editando} title={`Editar ${editando?.tipo}`} onClose={fechar}>
        {editando && (
          <MovimentacaoForm key={editando.id} tipo={editando.tipo} inicial={editando} saving={salvar.isPending}
            onCancel={fechar} onSubmit={(d) => salvar.mutate({ id: editando.id, ...d })} />
        )}
      </Modal>
    </div>
  );
}

const AVISO_ORCAMENTO = { alerta: ' · atenção', excedido: ' · limite atingido' };

export function OrcamentosDoMes({ periodo }) {
  const mes = mesDoPeriodo(periodo) ?? mesAtual();
  const { data, error } = useQuery({ queryKey: ['orcamentos', mes], queryFn: () => api.get(`/orcamentos${qs({ mes })}`) });
  return (
    <Card titulo="Orçamentos do mês" link={<Link to="/orcamentos" className="link-small">Gerenciar</Link>}>
      {mes !== mesAtual() && <p className="muted small">{formatMonthLong(mes)}</p>}
      {error && <p className="text-neg small">{error.message}</p>}
      {!data && !error && <Spinner />}
      {data && !data.length && (
        <EmptyState icon="pie" title="Nenhum orçamento neste mês">Defina um limite de gasto por categoria.</EmptyState>
      )}
      <ul className="budget-list">
        {data?.slice(0, 5).map((o) => (
          <li key={o.id}>
            <div className="budget-list__head">
              <span className="truncate">{o.categoria_nome}</span>
              <span className="budget-list__values"><strong>{formatMoneyCurto(o.utilizado)}</strong> / {formatMoneyCurto(o.valor_limite)}</span>
            </div>
            <Progress value={o.percentual} />
            <small className={{ alerta: 'text-warn', excedido: 'text-neg' }[o.situacao] ?? 'muted'}>
              {Math.round(o.percentual)}%{AVISO_ORCAMENTO[o.situacao]}
            </small>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const ICONES_META = [
  [/reserva|emerg/i, 'shield', '#0d9488'],
  [/viage|viaja|férias|ferias/i, 'plane', '#0284c7'],
  [/carro|moto|ve[ií]culo/i, 'car', '#ea580c'],
  [/casa|apartamento|im[oó]vel|reforma/i, 'home', '#9333ea'],
  [/curso|faculdade|estud/i, 'graduation', '#4f46e5'],
];

export function MetasResumo() {
  const { data, error } = useQuery({ queryKey: ['metas'], queryFn: () => api.get('/metas') });
  const visiveis = data ? [...data].sort((a, b) => a.concluida - b.concluida).slice(0, 3) : [];
  return (
    <Card titulo="Metas" link={<Link to="/metas" className="link-small">Ver metas</Link>}>
      {error && <p className="text-neg small">{error.message}</p>}
      {!data && !error && <Spinner />}
      <div className="stack">
        {visiveis.map((m) => {
          const [, icon, cor] = ICONES_META.find(([re]) => re.test(m.nome)) ?? [null, 'target', '#0d9488'];
          return (
            <div key={m.id} className="goal-chip" style={{ '--goal': cor }}>
              <div className="goal-chip__head">
                <IconTile icon={icon} color={cor} />
                <div className="list__main">
                  <span className="truncate">{m.nome}</span>
                  <small className="muted">{formatMoneyCurto(m.valor_acumulado)} de {formatMoneyCurto(m.valor_alvo)}</small>
                </div>
                <strong className="goal-chip__pct">{Math.round(m.percentual)}%</strong>
              </div>
              <Progress value={m.percentual} tone="goal" />
            </div>
          );
        })}
        <Link to="/metas?nova=1" className="btn-dashed"><Icon name="plus" size={18} /> Nova meta</Link>
      </div>
    </Card>
  );
}

export function ProximosVencimentos({ itens, marcar }) {
  const temVencida = itens.some((m) => m.vencida);
  return (
    <Card titulo="Próximos vencimentos" link={temVencida
      ? <Link to="/despesas?status=vencida&periodo=tudo" className="link-small">Ver vencidas</Link>
      : <Link to="/despesas" className="link-small">Ver despesas</Link>}>
      {itens.length ? (
        <ul className="list list--plain">
          {itens.map((m) => (
            <li key={m.id} className="list__item">
              <CategoryIcon nome={m.categoria_nome} cor={m.categoria_cor} />
              <div className="list__main">
                <span className="truncate">{m.descricao}</span>
                <small className={m.vencida ? 'text-neg' : 'muted'}>
                  {m.vencida ? 'Venceu' : 'Vence'} {diaMes(m.data)} · <Money value={m.valor} />
                </small>
              </div>
              <button type="button" className="btn btn--soft btn--sm" disabled={marcar.isPending}
                title="Marcar como paga" aria-label={`Marcar ${m.descricao} como paga`}
                onClick={() => marcar.mutate({ id: m.id, feita: true, tipo: m.tipo })}>
                Pagar
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Nada a pagar nos próximos 30 dias.</p>}
    </Card>
  );
}

const ICONES_CONTA = {
  dinheiro: 'wallet', corrente: 'banknote', poupanca: 'shield', carteira_digital: 'wallet', investimento: 'trending', outro: 'wallet',
};

export function SaldoPorConta({ contas }) {
  return (
    <Card titulo="Saldo por conta" link={<Link to="/contas" className="link-small">Gerenciar</Link>}>
      <div className="stack">
        {contas.map((c) => (
          <div key={c.id} className="account-row">
            <IconTile icon={ICONES_CONTA[c.tipo] ?? 'wallet'} color="var(--brand)" />
            <div className="list__main">
              <small className="muted">{TIPOS_CONTA[c.tipo]}</small>
              <span className="truncate">{c.nome}</span>
            </div>
            <Money value={c.saldo} signed />
          </div>
        ))}
        <Link to="/contas?nova=1" className="btn-dashed"><Icon name="plus" size={18} /> Adicionar conta</Link>
      </div>
    </Card>
  );
}
