import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Archive, Check, ChevronRight, Loader2, X } from 'lucide-react';
import { StatusBadge } from '../../../components/StatusBadge.jsx';
import { REQUEST_STATUS, STATUS_LIST } from '../../../utils/constants.js';

export function StatusPickerSheet({
  request,
  archivedStatuses = [],
  busy = false,
  onSelect,
  onClose
}) {
  const open = Boolean(request);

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

  const archivedSet = useMemo(() => new Set(archivedStatuses), [archivedStatuses]);
  const activeGroup = useMemo(
    () => STATUS_LIST.filter((item) => !archivedSet.has(item.value)),
    [archivedSet]
  );
  const archivedGroup = useMemo(
    () => STATUS_LIST.filter((item) => archivedSet.has(item.value)),
    [archivedSet]
  );

  if (!open) return null;

  const firstItem = request.items?.[0]?.description || request.description || '';

  const renderOption = (item, archivesRequest) => {
    const isCurrent = request.status === item.value;
    const isPartialOption = item.value === REQUEST_STATUS.ENTREGA_PARCIAL;
    const disabled = busy || (isCurrent && !isPartialOption);

    return (
      <button
        key={item.value}
        type="button"
        className={`status-pick-option tone-${item.tone} ${isCurrent ? 'is-current' : ''} ${archivesRequest ? 'is-archive-trigger' : ''}`.trim()}
        disabled={disabled}
        onClick={() => onSelect?.(request, item.value)}
        aria-pressed={isCurrent}
      >
        <span className="status-pick-left">
          <span className={`status-pick-dot tone-bg-${item.tone}`} aria-hidden="true" />
          <span className="status-pick-name">{item.value}</span>
        </span>
        <span className="status-pick-right">
          {isPartialOption ? (
            <span className="status-pick-partial-tag">
              <span>{isCurrent ? 'Editar productos' : 'Elegir productos'}</span>
              <ChevronRight size={13} aria-hidden="true" />
            </span>
          ) : null}
          {archivesRequest && !isCurrent ? (
            <span className="status-pick-archive-tag">
              <Archive size={12} aria-hidden="true" /> Archiva
            </span>
          ) : null}
          {busy && isCurrent ? (
            <Loader2 size={16} className="spin" aria-hidden="true" />
          ) : isCurrent && !isPartialOption ? (
            <span className="status-pick-current-tag">
              <Check size={14} aria-hidden="true" /> Actual
            </span>
          ) : null}
        </span>
      </button>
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
        className="sheet-panel sheet-panel-status"
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-picker-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div className="status-picker-head-copy">
            <h2 id="status-picker-title" className="sheet-title">
              Cambiar estado · #{request.id}
            </h2>
            <p className="sheet-subtitle">
              {request.areaName}
              {firstItem ? ` — ${firstItem}` : ''}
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
          <div className="status-picker-current">
            <span>Estado actual:</span>
            <StatusBadge status={request.status} />
          </div>

          {activeGroup.length > 0 ? (
            <div className="status-pick-group">
              <p className="status-pick-group-label">En proceso (se quedan en Activas)</p>
              <div className="status-pick-list">{activeGroup.map((item) => renderOption(item, false))}</div>
            </div>
          ) : null}

          {archivedGroup.length > 0 ? (
            <div className="status-pick-group">
              <p className="status-pick-group-label is-archive">
                <Archive size={13} aria-hidden="true" />
                <span>Finalizar y archivar automáticamente</span>
              </p>
              <div className="status-pick-list">{archivedGroup.map((item) => renderOption(item, true))}</div>
            </div>
          ) : null}
        </div>
      </section>
    </div>,
    document.body
  );
}
