import { REQUEST_STATUS } from './constants.js';
import { formatDate, localDateInput, parseDateOnly } from './format.js';

export const WORKFLOW_STEPS = [
  { key: 'requested', label: 'Solicitado', status: REQUEST_STATUS.NO_PROCESADO },
  { key: 'quoting', label: 'Cotizando', status: REQUEST_STATUS.EN_COTIZACION },
  { key: 'transit', label: 'Tránsito', status: REQUEST_STATUS.EN_TRANSITO },
  { key: 'warehouse', label: 'Bodega', status: REQUEST_STATUS.EN_BODEGA },
  { key: 'delivered', label: 'Entregado', status: REQUEST_STATUS.ENTREGADO }
];

const TERMINAL_STATUSES = new Set([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.CANCELADO,
  REQUEST_STATUS.NO_AUTORIZADO
]);

export function isTerminalStatus(status) {
  return TERMINAL_STATUSES.has(status);
}

export function getWorkflowStepIndex(status) {
  switch (status) {
    case REQUEST_STATUS.NO_PROCESADO:
      return 0;
    case REQUEST_STATUS.EN_COTIZACION:
      return 1;
    case REQUEST_STATUS.EN_TRANSITO:
      return 2;
    case REQUEST_STATUS.EN_BODEGA:
    case REQUEST_STATUS.ENTREGA_PARCIAL:
      return 3;
    case REQUEST_STATUS.ENTREGADO:
      return 4;
    default:
      return -1;
  }
}

/**
 * Devuelve el siguiente paso lógico de una solicitud para avanzar en 1 toque.
 */
export function getNextStepAction(request) {
  if (!request) return null;
  switch (request.status) {
    case REQUEST_STATUS.NO_PROCESADO:
      return { nextStatus: REQUEST_STATUS.EN_COTIZACION, label: 'Iniciar cotización' };
    case REQUEST_STATUS.EN_COTIZACION:
      return { nextStatus: REQUEST_STATUS.EN_TRANSITO, label: 'Marcar En Tránsito' };
    case REQUEST_STATUS.EN_TRANSITO:
      return { nextStatus: REQUEST_STATUS.EN_BODEGA, label: 'Recibir en Bodega' };
    case REQUEST_STATUS.EN_BODEGA:
      return { nextStatus: REQUEST_STATUS.ENTREGADO, label: 'Entregar a Depto.', completes: true };
    case REQUEST_STATUS.ENTREGA_PARCIAL: {
      const items = request.items || [];
      const delivered = items.filter((item) => item.delivered).length;
      const total = items.length || 1;
      return {
        openPartial: true,
        label: `Completar entrega (${delivered}/${total})`
      };
    }
    default:
      return null;
  }
}

export function diffDaysFromToday(dateOnly) {
  const target = parseDateOnly(dateOnly);
  const today = parseDateOnly(localDateInput());
  if (!target || !today) return 0;
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function getDueUrgency(requestDate, status) {
  if (isTerminalStatus(status)) {
    return { kind: 'closed', label: '', daysDiff: 0 };
  }
  const diff = diffDaysFromToday(requestDate);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      kind: 'overdue',
      label: abs === 1 ? 'Atrasada · ayer' : `Atrasada · hace ${abs} días`,
      shortLabel: abs === 1 ? 'Ayer' : `Hace ${abs}d`,
      daysDiff: diff
    };
  }
  if (diff === 0) {
    return { kind: 'today', label: 'Para hoy', shortLabel: 'Hoy', daysDiff: 0 };
  }
  if (diff === 1) {
    return { kind: 'tomorrow', label: 'Mañana', shortLabel: 'Mañana', daysDiff: 1 };
  }
  return {
    kind: 'upcoming',
    label: `Programada · ${formatDate(requestDate, { withYear: false })}`,
    shortLabel: formatDate(requestDate, { withYear: false }),
    daysDiff: diff
  };
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return 'ahora';
  const totalMinutes = Math.floor(ms / 60_000);
  if (totalMinutes < 1) return '< 1 min';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}h ${remMinutes}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function formatElapsedSince(iso) {
  if (!iso) return '';
  const start = new Date(iso).getTime();
  if (!Number.isFinite(start)) return '';
  const diff = Math.max(0, Date.now() - start);
  return `Hace ${formatDuration(diff)}`;
}
