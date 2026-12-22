import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from './Icon';
import { formatMoney } from '../utils/format';

export function Spinner({ label = 'Carregando...' }) {
  return <div className="spinner" role="status"><span className="sr-only">{label}</span></div>;
}

/** O servidor gratuito hiberna sem uso: se demorar, explica a espera em vez de só girar. */
export function PageLoader() {
  const [demorando, setDemorando] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDemorando(true), 5000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="page-loader">
      <Spinner />
      {demorando && <p className="muted small" role="status">O servidor está iniciando. Isso pode levar até 1 minuto.</p>}
    </div>
  );
}

export function EmptyState({ icon = 'search', title, children, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={36} />
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <EmptyState icon="alert" title="Não foi possível carregar os dados"
      action={onRetry && <button type="button" className="btn btn--ghost" onClick={onRetry}>Tentar novamente</button>}>
      {error?.message}
    </EmptyState>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {children && <div className="page-header__actions">{children}</div>}
    </div>
  );
}

export function Money({ value, signed = false, className = '' }) {
  const n = Number(value ?? 0);
  const tone = signed ? (n > 0 ? 'pos' : n < 0 ? 'neg' : '') : '';
  return <span className={`money ${tone && `money--${tone}`} ${className}`}>{formatMoney(value)}</span>;
}

export function StatCard({ label, value, icon, tone = 'neutral', footer, to }) {
  const Tag = to ? Link : 'div';
  return (
    <Tag to={to} className={`stat stat--${tone}`}>
      <div className="stat__head">
        <span>{label}</span>
        {icon && <span className="stat__icon"><Icon name={icon} size={18} /></span>}
      </div>
      <strong className="stat__value">{formatMoney(value)}</strong>
      {footer && <div className="stat__footer">{footer}</div>}
    </Tag>
  );
}

export function Progress({ value, tone }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const auto = pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : 'ok';
  return (
    <div className={`progress progress--${tone ?? auto}`} role="progressbar"
      aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress__bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Badge({ tone = 'neutral', children }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Pagination({ pagina, limite, total, onChange }) {
  const paginas = Math.max(1, Math.ceil(total / limite));
  if (paginas <= 1) return null;
  return (
    <nav className="pagination" aria-label="Paginação">
      <button type="button" className="btn-icon" disabled={pagina <= 1} onClick={() => onChange(pagina - 1)} aria-label="Página anterior">
        <Icon name="left" />
      </button>
      <span>Página {pagina} de {paginas}</span>
      <button type="button" className="btn-icon" disabled={pagina >= paginas} onClick={() => onChange(pagina + 1)} aria-label="Próxima página">
        <Icon name="right" />
      </button>
    </nav>
  );
}

export function CategoryDot({ color }) {
  return <span className="dot" style={{ background: color }} aria-hidden="true" />;
}
