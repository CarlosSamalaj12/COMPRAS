import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Send, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';

const QUICK_NUDGES = [
  '¿Cómo va este pedido?',
  'Lo necesitamos urgente para hoy',
  'Nos estamos quedando sin existencia',
  'Por favor confirmar fecha de entrega'
];

export function NudgeRequestSheet({ request, busy = false, onSubmit, onClose }) {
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
    if (busy) return;
    onSubmit?.(request, { note: note.trim() });
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="nudge-sheet-title">
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="nudge-sheet-title" className="sheet-title">
              Recordar a Compras · #{request.id}
            </h2>
            <p className="sheet-subtitle">
              Reenvía una alerta inmediata al equipo de Compras para que le den seguimiento a tu pedido.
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

        <form id="nudge-request-form" className="sheet-body approval-sheet-body" onSubmit={handleSubmit}>
          <div className="quick-chip-group">
            {QUICK_NUDGES.map((label) => (
              <button
                key={label}
                type="button"
                className={`quick-chip-btn ${note === label ? 'is-selected' : ''}`}
                onClick={() => setNote(label)}
                disabled={busy}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="details-supplier-field">
            <label htmlFor="nudge-note-input">
              <BellRing size={13} aria-hidden="true" /> Mensaje para Compras (opcional)
            </label>
            <textarea
              id="nudge-note-input"
              className="input details-supplier-textarea"
              rows={2}
              maxLength={300}
              placeholder="Ej. Lo necesitamos antes de las 3:00 pm para el turno de cena."
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={busy}
            />
          </div>
        </form>

        <footer className="sheet-footer">
          <Button variant="secondary" onClick={() => (!busy ? onClose?.() : null)} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" form="nudge-request-form" loading={busy}>
            <Send size={15} aria-hidden="true" /> Enviar recordatorio
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
