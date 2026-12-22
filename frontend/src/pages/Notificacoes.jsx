import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { useApiMutation } from '../hooks/useApiMutation';
import { hoje, toISO } from '../utils/dates';
import Icon from '../components/Icon';
import { PageHeader, EmptyState, ErrorState, PageLoader } from '../components/ui';

const ICONES = { despesa_vencida: 'alert', despesa_vencendo: 'bell', orcamento: 'pie', meta: 'target' };

/** Leva direto às despesas do alerta, que podem ser de outros meses. */
function destino(n) {
  if (n.tipo === 'despesa_vencida') return '/despesas?status=vencida&periodo=tudo';
  if (n.tipo === 'despesa_vencendo') {
    const limite = new Date();
    limite.setDate(limite.getDate() + 5);
    return `/despesas?status=pendente&inicio=${hoje()}&fim=${toISO(limite)}`;
  }
  return n.link;
}

export default function Notificacoes() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['notificacoes'], queryFn: () => api.get('/notificacoes') });
  const marcar = useApiMutation((id) => api.patch(`/notificacoes/${id}/lida`));
  const marcarTodas = useApiMutation(() => api.patch('/notificacoes/lidas'), { success: 'Notificações marcadas como lidas.' });

  return (
    <>
      <PageHeader title="Notificações" subtitle="Alertas de vencimentos, orçamentos e metas.">
        {data?.naoLidas > 0 && (
          <button type="button" className="btn btn--ghost" onClick={() => marcarTodas.mutate()}><Icon name="check" size={18} /> Marcar todas como lidas</button>
        )}
      </PageHeader>
      {isLoading && <PageLoader />}
      {error && <ErrorState error={error} onRetry={refetch} />}
      {data && !data.itens.length && <EmptyState icon="bell" title="Tudo em dia!">Você não tem alertas no momento.</EmptyState>}
      <ul className="notifications">
        {data?.itens.map((n) => (
          <li key={n.id} className={`notification notification--${n.nivel} ${n.lida ? 'is-read' : ''}`}>
            <span className="notification__icon"><Icon name={ICONES[n.tipo] ?? 'bell'} /></span>
            <div className="notification__body">
              <strong>{n.titulo}</strong>
              <p>{n.mensagem}</p>
              {n.link && <Link to={destino(n)} className="link-small" onClick={() => !n.lida && marcar.mutate(n.id)}>Ver detalhes</Link>}
            </div>
            {!n.lida && (
              <button type="button" className="btn-icon" aria-label="Marcar como lida" title="Marcar como lida" onClick={() => marcar.mutate(n.id)}>
                <Icon name="check" size={18} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
