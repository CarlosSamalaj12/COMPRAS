import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Send, ShieldCheck, UserCheck, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { toast } from '../../../store/toastStore.js';
import { ROLE_META } from '../../../utils/constants.js';
import { requestsApi } from '../services/requestsService.js';

export function RequestApprovalSheet({ request, onClose, onSubmitted }) {
  const open = Boolean(request);
  const [approvers, setApprovers] = useState([]);
  const [loadingApprovers, setLoadingApprovers] = useState(false);
  const [targetApproverId, setTargetApproverId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setTargetApproverId('');
    setNote('');
    setSubmitting(false);
    setLoadingApprovers(true);

    requestsApi
      .approvers()
      .then((list) => {
        if (!cancelled) setApprovers(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setApprovers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingApprovers(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, request?.id]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape' && !submitting) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const updated = await requestsApi.requestApproval(request.id, {
        targetApproverId: targetApproverId ? Number(targetApproverId) : null,
        note: note.trim()
      });
      toast.success(`Solicitud de autorización enviada para pedido #${request.id}.`);
      onSubmitted?.(updated);
      onClose?.();
    } catch (error) {
      toast.error(error?.message || 'No se pudo solicitar autorización.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!submitting && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-request-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="approval-request-title" className="sheet-title">
              Solicitar autorización · #{request.id}
            </h2>
            <p className="sheet-subtitle">
              {request.areaName} · Se notificará de inmediato al encargado de autorizar compras.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            onClick={() => (!submitting ? onClose?.() : null)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </header>

        <form id="request-approval-form" className="sheet-body approval-sheet-body" onSubmit={handleSubmit}>
          <div className="approval-sheet-info">
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              Mientras espera respuesta, el pedido seguirá visible y editable para cotización, pero no
              podrá avanzar a <strong>En Tránsito</strong> ni <strong>Entregado</strong> hasta ser autorizado.
            </span>
          </div>

          <div className="details-supplier-field">
            <label htmlFor="approval-target-select">
              <UserCheck size={13} aria-hidden="true" /> ¿A quién solicitar autorización?
            </label>
            <select
              id="approval-target-select"
              className="input"
              value={targetApproverId}
              onChange={(event) => setTargetApproverId(event.target.value)}
              disabled={submitting || loadingApprovers}
            >
              <option value="">
                {approvers.length > 1
                  ? `Todos los autorizadores (${approvers.length})`
                  : 'Encargado de autorizar compras (automático)'}
              </option>
              {approvers.map((person) => (
                <option key={person.id} value={String(person.id)}>
                  {person.name} · {ROLE_META[person.role]?.label || person.role}
                </option>
              ))}
            </select>
          </div>

          <div className="details-supplier-field">
            <label htmlFor="approval-request-note">Motivo o monto estimado (opcional)</label>
            <textarea
              id="approval-request-note"
              className="input details-supplier-textarea"
              rows={3}
              maxLength={300}
              placeholder="Ej. Cotización por Q2,450 con Distribuidora Central. Requiere visto bueno."
              value={note}
              onChange={(event) => setNote(event.target.value)}
              disabled={submitting}
            />
          </div>
        </form>

        <footer className="sheet-footer">
          <Button
            variant="secondary"
            onClick={() => (!submitting ? onClose?.() : null)}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button type="submit" form="request-approval-form" loading={submitting}>
            <Send size={15} aria-hidden="true" /> Enviar solicitud
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
