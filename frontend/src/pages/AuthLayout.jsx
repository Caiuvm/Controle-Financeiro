import Icon from '../components/Icon';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <div className="auth__card">
        <div className="brand brand--center">
          <span className="brand__logo"><Icon name="chart" size={18} /></span>
          <span>Controle Financeiro</span>
        </div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
        {footer && <div className="auth__footer">{footer}</div>}
      </div>
    </div>
  );
}
