import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Send, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { RECEIPT_STATUS } from '../../../utils/constants.js';

const QUICK_ISSUES = [
  'Faltó uno o más productos',
  'Llegó dañado o en mal estado',
  'Cantidad incompleta',
  'Producto distinto al solicitado'
];

export function ReceiptIssueSheet({ request, busy = false, onSubmit, onClose }) {
  const open = Boolean(request);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) setNote('');
  }, [open, request?.id]);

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
    if (busy || note.trim().length < 3) return;
    onSubmit?.(request, { status: RECEIPT_STATUS.ISSUE, note: note.trim() });
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="receipt-issue-title">
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="receipt-issue-title" className="sheet-title">
              Reportar faltante o daño · #{request.id}
            </h2>
            <p className="sheet-subtitle">
              Se notificará de inmediato a Compras y quedará registrado en la línea de tiempo.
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

        <form id="receipt-issue-form" className="sheet-body approval-sheet-body" onSubmit={handleSubmit}>
          <div className="quick-chip-group">
            {QUICK_ISSUES.map((label) => (
              <button
                key={label}
                type="button"
                className={`quick-chip-btn ${note.includes(label) ? 'is-selected' : ''}`}
                onClick={() => setNote((prev) => (prev ? `${prev}. ${label}` : label))}
                disabled={busy}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="details-supplier-field">
            <label htmlFor="receipt-issue-note">
              <AlertTriangle size={13} aria-hidden="true" /> ¿Qué ocurrió con la entrega? *
            </label>
            <textarea
              id="receipt-issue-note"
              className="input details-supplier-textarea"
              rows={3}
              maxLength={300}
              placeholder="Ej. Faltaron 2 cajas de leche y una bolsa de harina llegó rota."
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
            form="receipt-issue-form"
            variant="danger"
            loading={busy}
            disabled={note.trim().length < 3}
          >
            <Send size={15} aria-hidden="true" /> Enviar reporte
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
