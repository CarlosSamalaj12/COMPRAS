import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CheckCircle2, Circle, PackageCheck, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { formatDateTime, pluralize } from '../../../utils/format.js';

export function PartialDeliverySheet({
  request,
  busy = false,
  onSave,
  onClose
}) {
  const open = Boolean(request);
  const items = useMemo(() => (request?.items || []).filter((item) => item.id != null), [request]);

  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (open && request) {
      setSelectedIds(items.filter((item) => item.delivered).map((item) => item.id));
    }
  }, [open, request, items]);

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

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCount = items.length;
  const deliveredCount = selectedIds.length;
  const pendingCount = Math.max(0, totalCount - deliveredCount);
  const progress = totalCount > 0 ? Math.round((deliveredCount / totalCount) * 100) : 0;
  const allSelected = totalCount > 0 && deliveredCount === totalCount;

  if (!open) return null;

  const toggleItem = (itemId) => {
    setSelectedIds((current) =>
      current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId]
    );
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
        aria-labelledby="partial-delivery-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="partial-delivery-title" className="sheet-title">
              Entrega parcial · #{request.id}
            </h2>
            <p className="sheet-subtitle">
              {request.areaName} · Marca los productos que ya se entregaron y deja sin marcar los que faltan.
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

        <div className="sheet-body">
          <div className="partial-progress-box">
            <div className="partial-progress-top">
              <div className="partial-progress-counts">
                <span className="partial-pill partial-pill-done">
                  <PackageCheck size={14} aria-hidden="true" />
                  <span>
                    {deliveredCount} de {totalCount} {deliveredCount === 1 ? 'entregado' : 'entregados'}
                  </span>
                </span>
                {pendingCount > 0 ? (
                  <span className="partial-pill partial-pill-pending">
                    {pendingCount === 1 ? 'Falta 1' : `Faltan ${pendingCount}`}
                  </span>
                ) : (
                  <span className="partial-pill partial-pill-complete">Completo</span>
                )}
              </div>

              <div className="partial-quick-links">
                <button
                  type="button"
                  className="partial-link-btn"
                  onClick={() => setSelectedIds(items.map((item) => item.id))}
                  disabled={busy || allSelected}
                >
                  Marcar todos
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="partial-link-btn"
                  onClick={() => setSelectedIds([])}
                  disabled={busy || deliveredCount === 0}
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div
              className="partial-progress-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Avance de entrega"
            >
              <div
                className={`partial-progress-fill ${allSelected ? 'is-complete' : ''}`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <ul className="partial-checklist" aria-label="Productos de la solicitud">
            {items.map((item) => {
              const checked = selectedSet.has(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    className={`partial-item-btn ${checked ? 'is-delivered' : 'is-missing'}`}
                    onClick={() => toggleItem(item.id)}
                    disabled={busy}
                  >
                    <span className={`partial-checkbox ${checked ? 'is-checked' : ''}`} aria-hidden="true">
                      {checked ? <Check size={15} strokeWidth={3} /> : null}
                    </span>

                    <span className="partial-item-copy">
                      <span className="partial-item-main">
                        <strong className="req-item-qty">{item.quantity}×</strong>
                        <span className="partial-item-title">{item.description}</span>
                      </span>
                      {checked && item.delivered && item.deliveredAt ? (
                        <small className="partial-item-meta">
                          Entregado {formatDateTime(item.deliveredAt)}
                          {item.deliveredByName ? ` · ${item.deliveredByName}` : ''}
                        </small>
                      ) : null}
                    </span>

                    <span className={`partial-item-state ${checked ? 'is-delivered' : 'is-missing'}`}>
                      {checked ? (
                        <>
                          <CheckCircle2 size={13} aria-hidden="true" />
                          <span>Entregado</span>
                        </>
                      ) : (
                        <>
                          <Circle size={12} aria-hidden="true" />
                          <span>Falta</span>
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          {allSelected ? (
            <div className="partial-complete-callout">
              <CheckCircle2 size={18} aria-hidden="true" />
              <p>
                Marcaste {pluralize(totalCount, 'producto', 'todos los productos')}. Al confirmar pasará
                automáticamente a <strong>Entregado a Depto.</strong>
              </p>
            </div>
          ) : null}
        </div>

        <footer className="sheet-footer">
          <Button variant="secondary" onClick={() => (!busy ? onClose?.() : null)} disabled={busy}>
            Cancelar
          </Button>

          {allSelected ? (
            <Button
              onClick={() =>
                onSave?.(request, {
                  deliveredItemIds: selectedIds,
                  autoComplete: true
                })
              }
              loading={busy}
            >
              Marcar Entregado a Depto.
            </Button>
          ) : (
            <Button
              onClick={() =>
                onSave?.(request, {
                  deliveredItemIds: selectedIds,
                  autoComplete: false
                })
              }
              loading={busy}
            >
              Guardar entrega ({deliveredCount}/{totalCount})
            </Button>
          )}
        </footer>
      </section>
    </div>,
    document.body
  );
}
