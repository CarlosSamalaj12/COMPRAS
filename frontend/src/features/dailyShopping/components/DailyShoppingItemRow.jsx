import { Ban, Check, Loader2, Lock, MoreVertical } from 'lucide-react';
import { formatDateTime } from '../../../utils/format.js';

export function DailyShoppingItemRow({
  item,
  busy = false,
  readOnly = false,
  onToggle,
  onOpenActions
}) {
  const cancelled = Boolean(item.cancelled);
  const completed = Boolean(item.completed);
  const rowClass = [
    'daily-card-row',
    completed ? 'is-completed' : '',
    cancelled ? 'is-cancelled' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const dotClass = cancelled
    ? 'is-cancelled'
    : completed
      ? 'is-completed'
      : item.notes && /urgent|urgente|hoy|ya/i.test(item.notes)
        ? 'is-urgent'
        : 'is-pending';

  const metaCopy = cancelled
    ? `Canceló ${item.cancelledByName || 'Compras'}${item.cancelledAt ? ` · ${formatDateTime(item.cancelledAt)}` : ''}`
    : completed
      ? `Compró ${item.completedByName || 'Compras'}${item.completedAt ? ` · ${formatDateTime(item.completedAt)}` : ''}`
      : `Agregó ${item.createdByName}`;

  return (
    <li className={rowClass}>
      {readOnly ? (
        <span className="daily-check-hit" aria-hidden="true">
          <span className={`daily-check-circle is-static ${completed ? 'is-checked' : ''}`}>
            {completed ? <Check size={16} strokeWidth={3} /> : <Lock size={13} />}
          </span>
        </span>
      ) : (
        <button
          type="button"
          className="daily-check-hit"
          onClick={() => onToggle(item)}
          disabled={busy || cancelled}
          aria-pressed={completed}
          aria-label={
            completed
              ? `Marcar como pendiente: ${item.title}`
              : `Marcar como comprada: ${item.title}`
          }
          title={cancelled ? 'Reactiva la compra desde el menú para marcarla' : undefined}
        >
          <span
            className={`daily-check-circle ${completed ? 'is-checked' : ''} ${cancelled ? 'is-cancelled' : ''}`}
          >
            {busy ? (
              <Loader2 size={16} className="spin" aria-hidden="true" />
            ) : completed ? (
              <Check size={16} strokeWidth={3} aria-hidden="true" />
            ) : cancelled ? (
              <Ban size={14} aria-hidden="true" />
            ) : null}
          </span>
        </button>
      )}

      <div className="daily-card-copy">
        <div className="daily-card-headline">
          <h3>{item.title}</h3>
          {item.quantity ? <span className="daily-qty-chip">{item.quantity}</span> : null}
        </div>

        <p className="daily-card-sub">
          <span className={`daily-sub-dot ${dotClass}`} aria-hidden="true" />
          <span className="daily-card-sub-text">
            {item.notes ? (
              <>
                <strong className="daily-note-inline">{item.notes}</strong>
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            <span>{metaCopy}</span>
          </span>
        </p>
      </div>

      {!readOnly ? (
        <button
          type="button"
          className="daily-more-btn"
          onClick={() => onOpenActions?.(item)}
          disabled={busy}
          aria-label={`Opciones para ${item.title}`}
        >
          <MoreVertical size={18} aria-hidden="true" />
        </button>
      ) : null}
    </li>
  );
}
