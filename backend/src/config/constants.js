export const ROLES = Object.freeze({
  ADMIN: 'admin',
  COMPRAS: 'compras',
  SOLICITANTE: 'solicitante'
});

export const ROLE_VALUES = Object.freeze([ROLES.ADMIN, ROLES.COMPRAS, ROLES.SOLICITANTE]);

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
  ARCHIVE_CONFIG_UPDATED: 'requests:archive-config-updated',
  REPORT_UPDATED: 'report:updated',
  DAILY_CHANGED: 'daily:changed',
  ACTIVITY_CREATED: 'activity:created',
  USER_UPDATED: 'user:updated',
  USER_DELETED: 'user:deleted',
  AREA_CHANGED: 'area:changed',
  PASSKEY_CHANGED: 'passkey:changed'
});
