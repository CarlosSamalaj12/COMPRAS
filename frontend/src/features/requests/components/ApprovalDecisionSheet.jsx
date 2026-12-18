import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, ShieldX, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { APPROVAL_STATUS } from '../../../utils/constants.js';

export function ApprovalDecisionSheet({ request, mode = APPROVAL_STATUS.REJECTED, busy = false, onConfirm, onClose }) {
  const open = Boolean(request);
  const isApprove = mode === APPROVAL_STATUS.APPROVED;
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) setNote('');
  }, [open, request?.id, mode]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (busy) return;
    onConfirm?.(request, { decision: mode, note: note.trim() });
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-decision-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="approval-decision-title" className="sheet-title">
              {isApprove ? `Autorizar pedido #${request.id}` : `No autorizar pedido #${request.id}`}
            </h2>
            <p className="sheet-subtitle">
              {isApprove
                ? 'Se avisará de inmediato a Compras que la compra fue autorizada.'
                : 'La solicitud cambiará automáticamente al estado «No Autorizado» y se avisará a Compras.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            onClick={() => (!busy ? onClose?.() : null)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </header>

        <form id="approval-decision-form" className="sheet-body approval-sheet-body" onSubmit={handleSubmit}>
          <div className="details-supplier-field">
            <label htmlFor="approval-decision-note">
              {isApprove ? 'Observación opcional para Compras' : 'Motivo del rechazo (opcional)'}
            </label>
            <textarea
              id="approval-decision-note"
              className="input details-supplier-textarea"
              rows={3}
              maxLength={300}
              placeholder={
                isApprove
                  ? 'Ej. Autorizado hasta Q2,500 · proceder con compra.'
                  : 'Ej. Posponer para la próxima semana / buscar otra cotización.'
              }
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
              autoFocus
            />
          </div>
        </form>

        <footer className="sheet-footer">
          <Button variant="secondary" onClick={() => (!busy ? onClose?.() : null)} disabled={busy}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="approval-decision-form"
            variant={isApprove ? 'primary' : 'danger'}
            loading={busy}
          >
            {isApprove ? (
              <>
                <ShieldCheck size={16} aria-hidden="true" /> Autorizar compra
              </>
            ) : (
              <>
                <ShieldX size={16} aria-hidden="true" /> Marcar No Autorizado
              </>
            )}
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
