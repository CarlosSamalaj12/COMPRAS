export const ROLES = Object.freeze({
  ADMIN: 'admin',
  AUTORIZADOR: 'autorizador',
  COMPRAS: 'compras',
  SOLICITANTE: 'solicitante'
});

export const ROLE_VALUES = Object.freeze([
  ROLES.ADMIN,
  ROLES.AUTORIZADOR,
  ROLES.COMPRAS,
  ROLES.SOLICITANTE
]);

export const APPROVAL_STATUS = Object.freeze({
  NONE: 'none',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
});

export const APPROVAL_STATUS_VALUES = Object.freeze(Object.values(APPROVAL_STATUS));

export const RECEIPT_STATUS = Object.freeze({
  NONE: 'none',
  CONFIRMED: 'confirmed',
  ISSUE: 'issue'
});

export const RECEIPT_STATUS_VALUES = Object.freeze(Object.values(RECEIPT_STATUS));

// Los valores son exactamente los que se muestran y guardan. No cambiar las tildes.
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

export const REQUEST_STATUS_VALUES = Object.freeze([
  REQUEST_STATUS.EN_BODEGA,
  REQUEST_STATUS.NO_PROCESADO,
  REQUEST_STATUS.ENTREGA_PARCIAL,
  REQUEST_STATUS.CANCELADO,
  REQUEST_STATUS.NO_AUTORIZADO,
  REQUEST_STATUS.EN_TRANSITO,
  REQUEST_STATUS.EN_COTIZACION,
  REQUEST_STATUS.ENTREGADO
]);

export const DEFAULT_REQUEST_STATUS = REQUEST_STATUS.NO_PROCESADO;

export const DEFAULT_ARCHIVED_STATUSES = Object.freeze([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.CANCELADO
]);

export const PROCESSED_STATUSES = Object.freeze([
  REQUEST_STATUS.EN_COTIZACION,
  REQUEST_STATUS.EN_TRANSITO,
  REQUEST_STATUS.EN_BODEGA,
  REQUEST_STATUS.ENTREGA_PARCIAL,
  REQUEST_STATUS.ENTREGADO
]);

export const ACTIVITY_CATEGORIES = Object.freeze({
  REQUESTS: 'requests',
  STATUS: 'status',
  DAILY: 'daily',
  CONFIG: 'config',
  ADMIN: 'admin'
});

export const ACTIVITY_CATEGORY_VALUES = Object.freeze(Object.values(ACTIVITY_CATEGORIES));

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
