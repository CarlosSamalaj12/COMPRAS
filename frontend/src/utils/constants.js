export const ROLES = Object.freeze({
  ADMIN: 'admin',
  AUTORIZADOR: 'autorizador',
  COMPRAS: 'compras',
  SOLICITANTE: 'solicitante'
});

export function isAdminRole(role) {
  return role === ROLES.ADMIN || role === ROLES.AUTORIZADOR;
}

export function isApproverRole(role) {
  return role === ROLES.AUTORIZADOR || role === ROLES.ADMIN;
}

export function isPurchasingRole(role) {
  return role === ROLES.COMPRAS || role === ROLES.ADMIN || role === ROLES.AUTORIZADOR;
}

export const ROLE_OPTIONS = [
  { value: 'solicitante', label: 'Solicitante (área operativa)' },
  { value: 'compras', label: 'Encargado de Compras' },
  { value: 'autorizador', label: 'Autorizador de Compras (privilegios de Admin)' },
  { value: 'admin', label: 'Administrador' }
];

export const ROLE_META = {
  admin: { label: 'Administrador', tone: 'violet' },
  autorizador: { label: 'Autorizador', tone: 'amber' },
  compras: { label: 'Compras', tone: 'teal' },
  solicitante: { label: 'Solicitante', tone: 'neutral' }
};

export const APPROVAL_STATUS = Object.freeze({
  NONE: 'none',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
});

export const RECEIPT_STATUS = Object.freeze({
  NONE: 'none',
  CONFIRMED: 'confirmed',
  ISSUE: 'issue'
});

// Los valores deben coincidir exactamente con el backend.
export const REQUEST_STATUS = Object.freeze({
  EN_BODEGA: 'En Bodega',
  NO_PROCESADO: 'No Procesado',
  ENTREGA_PARCIAL: 'Entrega parcial',
  CANCELADO: 'Se Cancelo el pedido',
  NO_AUTORIZADO: 'No Autorizado',
  EN_TRANSITO: 'En Transito',
  EN_COTIZACION: 'En cotización',
  ENTREGADO: 'Entregado a Depto.'
});

export const STATUS_LIST = [
  { value: REQUEST_STATUS.NO_PROCESADO, tone: 'neutral', short: 'No Procesado' },
  { value: REQUEST_STATUS.EN_COTIZACION, tone: 'violet', short: 'En cotización' },
  { value: REQUEST_STATUS.EN_TRANSITO, tone: 'cyan', short: 'En Transito' },
  { value: REQUEST_STATUS.EN_BODEGA, tone: 'teal', short: 'En Bodega' },
  { value: REQUEST_STATUS.ENTREGA_PARCIAL, tone: 'amber', short: 'Entrega parcial' },
  { value: REQUEST_STATUS.ENTREGADO, tone: 'green', short: 'Entregado a Depto.' },
  { value: REQUEST_STATUS.CANCELADO, tone: 'dark', short: 'Se Cancelo el pedido' },
  { value: REQUEST_STATUS.NO_AUTORIZADO, tone: 'red', short: 'No Autorizado' }
];

export const DEFAULT_ARCHIVED_STATUSES = Object.freeze([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.CANCELADO
]);

export const CLOSED_ARCHIVED_PRESET = Object.freeze([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.CANCELADO,
  REQUEST_STATUS.NO_AUTORIZADO
]);

export const STATUS_META = Object.fromEntries(STATUS_LIST.map((item) => [item.value, item]));

export const STATUS_OPTIONS = STATUS_LIST.map((item) => ({ value: item.value, label: item.value }));

export const SOCKET_EVENTS = Object.freeze({
  REQUEST_CREATED: 'request:created',
  REQUEST_UPDATED: 'request:updated',
  APPROVAL_REQUESTED: 'request:approval-requested',
  APPROVAL_DECIDED: 'request:approval-decided',
  RECEIPT_UPDATED: 'request:receipt-updated',
  REQUEST_NUDGED: 'request:nudged',
  ARCHIVE_CONFIG_UPDATED: 'requests:archive-config-updated',
  REMINDER_CONFIG_UPDATED: 'requests:reminder-config-updated',
  REPORT_UPDATED: 'report:updated',
  DAILY_CHANGED: 'daily:changed',
  ACTIVITY_CREATED: 'activity:created',
  USER_UPDATED: 'user:updated',
  USER_DELETED: 'user:deleted',
  AREA_CHANGED: 'area:changed',
  SUPPLIER_CHANGED: 'supplier:changed',
  TEMPLATE_CHANGED: 'template:changed',
  PASSKEY_CHANGED: 'passkey:changed'
});

export const REQUEST_PAGE_SIZE = 12;
export const REPORT_ITEM_LIMIT = 200;
