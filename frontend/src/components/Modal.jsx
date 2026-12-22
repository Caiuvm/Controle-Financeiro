import { useEffect, useRef } from 'react';
import Icon from './Icon';

/** Modal acessível baseado em <dialog> nativo (foco, Esc e backdrop gerenciados pelo navegador). */
export default function Modal({ open, title, onClose, children, size = 'md' }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`modal modal--${size}`}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => {
        // Um clique fora não pode descartar um formulário em preenchimento.
        if (e.target === ref.current && !ref.current.querySelector('form')) onClose();
      }}
      aria-labelledby="modal-title"
    >
      {open && (
        <div className="modal__content">
          <header className="modal__header">
            <h2 id="modal-title">{title}</h2>
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Fechar">
              <Icon name="x" />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
