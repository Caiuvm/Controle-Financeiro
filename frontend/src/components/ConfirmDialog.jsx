import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from './Modal';

const ConfirmContext = createContext(null);

/** Fornece confirm({ title, message, confirmText, danger }) => Promise<boolean>. */
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((opts) => new Promise((resolve) => {
    resolver.current = resolve;
    setState(opts);
  }), []);

  const close = (result) => {
    resolver.current?.(result);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal open={!!state} title={state?.title ?? 'Confirmar'} onClose={() => close(false)} size="sm">
        <p className="modal__text">{state?.message}</p>
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" onClick={() => close(false)}>Cancelar</button>
          <button type="button" className={`btn ${state?.danger ? 'btn--danger' : 'btn--primary'}`} onClick={() => close(true)}>
            {state?.confirmText ?? 'Confirmar'}
          </button>
        </div>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);
