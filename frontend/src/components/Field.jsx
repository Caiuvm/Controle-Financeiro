import { useId, useState } from 'react';
import Icon from './Icon';

/** Campo de formulário com rótulo, dica e mensagem de erro associados (acessibilidade). */
export default function Field({ label, hint, error, children, className = '' }) {
  const id = useId();
  const child = typeof children === 'function' ? children(id) : children;
  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {child}
      {hint && !error && <small className="field__hint">{hint}</small>}
      {error && <small className="field__error" role="alert">{error}</small>}
    </div>
  );
}

export function MoneyInput({ id, ...props }) {
  return (
    <div className="input-prefix">
      <span aria-hidden="true">R$</span>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" placeholder="0,00"
        pattern="-?[0-9.]*[,.]?[0-9]{0,2}" title="Use o formato 1.234,56" {...props} />
    </div>
  );
}

export function PasswordInput({ id, ...props }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="input-password">
      <input id={id} type={visivel ? 'text' : 'password'} {...props} />
      <button type="button" className="btn-icon" aria-pressed={visivel} aria-label="Mostrar senha"
        title={visivel ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisivel((v) => !v)}>
        <Icon name={visivel ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  );
}
