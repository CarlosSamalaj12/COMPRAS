import {
  APPROVAL_STATUS,
  DEFAULT_ARCHIVED_STATUSES,
  DEFAULT_REQUEST_STATUS,
  RECEIPT_STATUS,
  REQUEST_STATUS,
  REQUEST_STATUS_VALUES,
  ROLES
} from '../config/constants.js';
import { areaModel } from '../models/areaModel.js';
import { dailyShoppingModel } from '../models/dailyShoppingModel.js';
import { requestModel } from '../models/requestModel.js';
import { settingsModel } from '../models/settingsModel.js';
import { userModel } from '../models/userModel.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { nowIso, todayDateOnly } from '../utils/dates.js';
import { pushService } from './pushService.js';
import {
  emitApprovalDecided,
  emitApprovalRequested,
  emitArchiveConfigUpdated,
  emitReceiptUpdated,
  emitReminderConfigUpdated,
  emitReportUpdated,
  emitRequestCreated,
  emitRequestNudged,
  emitRequestUpdated
} from './socketService.js';
import { storageService } from './storageService.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';

const STATUS_TONE = {
  [REQUEST_STATUS.ENTREGADO]: 'green',
  [REQUEST_STATUS.ENTREGA_PARCIAL]: 'amber',
  [REQUEST_STATUS.CANCELADO]: 'dark',
  [REQUEST_STATUS.NO_AUTORIZADO]: 'red',
  [REQUEST_STATUS.EN_BODEGA]: 'teal',
  [REQUEST_STATUS.EN_TRANSITO]: 'cyan',
  [REQUEST_STATUS.EN_COTIZACION]: 'violet',
  [REQUEST_STATUS.NO_PROCESADO]: 'neutral'
};

const ARCHIVE_SETTING_KEY = 'request_archive_statuses';
const REMINDER_SETTING_KEY = 'daily_reminder_config';
const DEFAULT_REMINDER_CONFIG = Object.freeze({ enabled: true, time: '08:00' });
const TERMINAL_SCHEDULE_STATUSES = Object.freeze([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.CANCELADO,
  REQUEST_STATUS.NO_AUTORIZADO
]);
const TERMINAL_STATUS_SET = new Set(TERMINAL_SCHEDULE_STATUSES);
const BLOCKED_WHILE_PENDING_APPROVAL = new Set([
  REQUEST_STATUS.EN_TRANSITO,
  REQUEST_STATUS.EN_BODEGA,
  REQUEST_STATUS.ENTREGA_PARCIAL,
  REQUEST_STATUS.ENTREGADO
]);
const RECEIPT_ELIGIBLE_STATUSES = new Set([
  REQUEST_STATUS.ENTREGADO,
  REQUEST_STATUS.ENTREGA_PARCIAL
]);
const NUDGE_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutos entre recordatorios por solicitud
const VALID_STATUS_SET = new Set(REQUEST_STATUS_VALUES);

function normalizeArchivedStatuses(statuses) {
  if (!Array.isArray(statuses)) return [...DEFAULT_ARCHIVED_STATUSES];
  const unique = [];
  for (const status of statuses) {
    if (VALID_STATUS_SET.has(status) && !unique.includes(status)) {
      unique.push(status);
    }
  }
  return unique;
}

const truncate = (text, max = 140) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function isPurchasingRole(role) {
  return role === ROLES.COMPRAS || role === ROLES.ADMIN || role === ROLES.AUTORIZADOR;
}

function isApproverRole(role) {
  return role === ROLES.AUTORIZADOR || role === ROLES.ADMIN;
}

function itemsSummary(request) {
  const items = request.items ?? [];
  if (items.length === 0) return `${request.quantity} × ${request.description}`;
  const [first] = items;
  const head = `${first.quantity} × ${first.description}`;
  if (items.length === 1) return head;
  return `${head} y ${items.length - 1} producto${items.length - 1 === 1 ? '' : 's'} más`;
}

function assertCanView(user, request) {
  if (isPurchasingRole(user.role)) return;
  if (user.areaId == null || request.areaId !== user.areaId) {
    throw forbidden('No puedes ver solicitudes de otra área.');
  }
}

function buildDeliveryNote(request, fallbackNote = '') {
  if (fallbackNote) return fallbackNote;
  const items = request.items ?? [];
  if (items.length === 0) return '';
  const delivered = items.filter((item) => item.delivered);
  const pending = items.filter((item) => !item.delivered);
  if (pending.length === 0) {
    return `Entregados todos los productos (${delivered.length}/${items.length})`;
  }
  const missingNames = pending
    .slice(0, 3)
    .map((item) => item.description)
    .join(', ');
  const extra = pending.length > 3 ? ` y ${pending.length - 3} más` : '';
  return `Entregados ${delivered.length} de ${items.length} · Faltan: ${missingNames}${extra}`;
}

function validateDeliveredIdsForRequest(request, deliveredItemIds) {
  const validIds = new Set((request.items ?? []).map((item) => item.id).filter((id) => id != null));
  for (const itemId of deliveredItemIds) {
    if (!validIds.has(Number(itemId))) {
      throw badRequest('Uno de los productos seleccionados no pertenece a esta solicitud.');
    }
  }
}

export const requestService = {
  listAssignees(areaId = null) {
    return userModel.listAssignees(areaId);
  },

  listApprovers() {
    return userModel.listApprovers({ includeAdminsFallback: true });
  },

  getArchiveConfig() {
    const saved = settingsModel.getJson(ARCHIVE_SETTING_KEY, [...DEFAULT_ARCHIVED_STATUSES]);
    return {
      archivedStatuses: normalizeArchivedStatuses(saved.value),
      defaultArchivedStatuses: [...DEFAULT_ARCHIVED_STATUSES],
      updatedByName: saved.updatedByName,
      updatedAt: saved.updatedAt
    };
  },

  updateArchiveConfig(user, { archivedStatuses }) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden actualizar las reglas de archivo del equipo.');
    }
    const normalized = normalizeArchivedStatuses(archivedStatuses);
    settingsModel.setJson(ARCHIVE_SETTING_KEY, normalized, {
      updatedById: user.id,
      updatedByName: user.name
    });
    const config = this.getArchiveConfig();
    emitArchiveConfigUpdated(config);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'archive_config.updated',
      tone: 'teal',
      entityType: 'archive_config',
      title: 'Reglas de auto-archivo actualizadas',
      changeSummary:
        normalized.length > 0
          ? `Archiva: ${normalized.join(', ')}`
          : 'Auto-archivo desactivado',
      details: `${normalized.length} estado${normalized.length === 1 ? '' : 's'} configurado${normalized.length === 1 ? '' : 's'} para archivarse automáticamente.`
    });
    return config;
  },

  list(user, query = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 12;
    const baseFilters = {
      areaId: query.areaId ?? null,
      assignedToId: query.assignedToId ?? null,
      from: query.from,
      to: query.to,
      search: query.search || undefined
    };

    if (user.role === ROLES.SOLICITANTE) {
      baseFilters.areaId = user.areaId ?? -1;
      baseFilters.assignedToId = null;
    }

    const archiveConfig = this.getArchiveConfig();
    const effectiveArchivedStatuses =
      query.archiveStatuses !== undefined
        ? normalizeArchivedStatuses(query.archiveStatuses)
        : archiveConfig.archivedStatuses;

    const counts = requestModel.countsByStatus(baseFilters);
    const filters = {
      ...baseFilters,
      status: query.status || undefined,
      approvalStatus: query.approvalStatus || undefined
    };

    if (!filters.status && !filters.approvalStatus) {
      if (query.view === 'active') {
        filters.excludeStatuses = effectiveArchivedStatuses;
      } else if (query.view === 'archived') {
        filters.includeStatuses = effectiveArchivedStatuses;
      }
    }

    const { items, total } = requestModel.list({ ...filters, page, limit });

    return {
      items,
      counts,
      archiveConfig,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  },

  getById(user, id) {
    const request = requestModel.findById(id);
    if (!request) throw notFound('Solicitud no encontrada.');
    assertCanView(user, request);
    return request;
  },

  async create(user, payload, files = []) {
    const uploadedFiles = Array.isArray(files) ? files : files ? [files] : [];
    const areaId = user.areaId != null ? user.areaId : isApproverRole(user.role) ? payload.areaId : null;
    if (areaId == null) throw badRequest('Debes tener un área de uso asignada para crear solicitudes.');

    const area = areaModel.findById(areaId);
    if (!area) throw badRequest('El área de uso seleccionada no existe.');
    if (!area.active) throw badRequest('El área de uso seleccionada está inactiva.');

    const items = payload.items ?? [];
    if (items.length === 0) throw badRequest('Agrega al menos un producto a comprar.');
    if (uploadedFiles.length === 0) throw badRequest('Agrega al menos una fotografía de lo solicitado.');
    if (uploadedFiles.length > 6) throw badRequest('Puedes subir como máximo 6 fotografías por solicitud.');

    let assignedToId = null;
    let assignedToName = 'Departamento de Compras';

    if (payload.assignedToId != null) {
      const assignee = userModel.findById(payload.assignedToId);
      if (
        !assignee ||
        !assignee.active ||
        !isPurchasingRole(assignee.role) ||
        !assignee.areaId ||
        !assignee.areaIsPurchasing
      ) {
        throw badRequest('Selecciona un encargado de compras activo como destinatario del pedido.');
      }
      assignedToId = assignee.id;
      assignedToName = assignee.name;
    } else {
      const purchasingArea = areaModel.findDefaultPurchasing();
      if (purchasingArea?.name) {
        assignedToName = /^depto|^departamento/i.test(purchasingArea.name)
          ? purchasingArea.name
          : `Departamento de ${purchasingArea.name}`;
      }
    }

    const photos = [];
    for (const file of uploadedFiles) {
      photos.push(await storageService.saveImage(file.buffer, { folder: 'requests' }));
    }

    const request = requestModel.create({
      areaId: area.id,
      areaName: area.name,
      requesterId: user.id,
      requesterName: user.name,
      assignedToId,
      assignedToName,
      items,
      photos,
      requestDate: payload.requestDate,
      supplierContact: payload.supplierContact ?? '',
      supplierDetails: payload.supplierDetails ?? '',
      notes: payload.notes ?? '',
      status: DEFAULT_REQUEST_STATUS
    });

    requestModel.addHistory({
      requestId: request.id,
      fromStatus: null,
      toStatus: request.status,
      changedById: user.id,
      changedByName: user.name,
      note: 'Solicitud creada'
    });

    emitRequestCreated(request);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.REQUESTS,
      action: 'request.created',
      tone: 'green',
      entityType: 'request',
      entityId: request.id,
      title: `Nueva solicitud · #${request.id}`,
      changeSummary: `Creada → ${request.status}`,
      details: `${request.areaName} · ${truncate(itemsSummary(request), 150)} · Para: ${request.assignedToName}`
    });

    const staffIds = userModel.listAssignees().map((staff) => staff.id);
    const recipients = [...new Set([request.assignedToId, ...staffIds])].filter(
      (id) => id != null && id !== user.id
    );

    void pushService
      .sendToUsers(recipients, {
        title: 'Nueva solicitud de compra',
        body: `${request.areaName}: ${truncate(itemsSummary(request), 110)}`,
        url: `/requests?focus=${request.id}`,
        tag: `request-created-${request.id}`,
        type: 'request:created',
        requestId: request.id
      })
      .catch((error) => console.error('[push] notifyRequestCreated:', error));

    return request;
  },

  updateStatus(user, id, { status, note = '', deliveredItemIds }) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden cambiar el estado de una solicitud.');
    }

    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    const hasItemSelection = Array.isArray(deliveredItemIds);
    if (current.status === status && !hasItemSelection) return current;

    if (
      current.approvalStatus === APPROVAL_STATUS.PENDING &&
      BLOCKED_WHILE_PENDING_APPROVAL.has(status)
    ) {
      throw badRequest(
        'Esta solicitud está pendiente de autorización. Espera la aprobación antes de avanzar la compra o cancela la solicitud de autorización.'
      );
    }

    if (hasItemSelection) {
      validateDeliveredIdsForRequest(current, deliveredItemIds);
    }

    let updated;
    if (hasItemSelection) {
      updated = requestModel.updateDeliveredItems(id, deliveredItemIds, {
        userId: user.id,
        userName: user.name,
        status
      });
    } else {
      if (status === REQUEST_STATUS.ENTREGADO) {
        requestModel.markAllItemsDelivered(id, { userId: user.id, userName: user.name });
      }
      updated = requestModel.updateStatus(id, status);
    }

    const historyNote =
      hasItemSelection && status === REQUEST_STATUS.ENTREGA_PARCIAL
        ? buildDeliveryNote(updated, note)
        : note;

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: status,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    emitRequestUpdated(updated, current.status);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: 'request.status_changed',
      tone: STATUS_TONE[status] || 'violet',
      entityType: 'request',
      entityId: updated.id,
      title: `Cambio de estado · Solicitud #${updated.id}`,
      changeSummary: `${current.status} → ${status}`,
      details: historyNote || `${updated.areaName} · ${truncate(itemsSummary(updated), 140)}`
    });

    if (updated.requesterId != null && updated.requesterId !== user.id) {
      void pushService
        .sendToUsers([updated.requesterId], {
          title: `Solicitud #${updated.id}: ${status}`,
          body: truncate(historyNote || itemsSummary(updated), 100),
          url: '/requests',
          tag: `request-status-${updated.id}`,
          type: 'request:updated',
          requestId: updated.id,
          status
        })
        .catch((error) => console.error('[push] notifyStatusChanged:', error));
    }

    return updated;
  },

  updateDelivery(user, id, { deliveredItemIds, autoComplete = false, note = '' }) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden actualizar los productos entregados.');
    }

    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    if (current.approvalStatus === APPROVAL_STATUS.PENDING) {
      throw badRequest(
        'Esta solicitud está pendiente de autorización. Espera la aprobación antes de registrar entregas.'
      );
    }
    validateDeliveredIdsForRequest(current, deliveredItemIds);

    const uniqueIds = [...new Set(deliveredItemIds.map(Number))];
    const totalItems = current.items?.length ?? 0;
    const allDelivered = totalItems > 0 && uniqueIds.length === totalItems;
    const nextStatus =
      autoComplete && allDelivered ? REQUEST_STATUS.ENTREGADO : REQUEST_STATUS.ENTREGA_PARCIAL;

    const updated = requestModel.updateDeliveredItems(id, uniqueIds, {
      userId: user.id,
      userName: user.name,
      status: nextStatus
    });

    const historyNote = buildDeliveryNote(updated, note);
    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: nextStatus,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    emitRequestUpdated(updated, current.status);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: 'request.delivery_updated',
      tone: nextStatus === REQUEST_STATUS.ENTREGADO ? 'green' : 'amber',
      entityType: 'request',
      entityId: updated.id,
      title:
        nextStatus === REQUEST_STATUS.ENTREGADO
          ? `Entrega completada · Solicitud #${updated.id}`
          : `Entrega parcial · Solicitud #${updated.id}`,
      changeSummary:
        current.status === nextStatus
          ? `${updated.deliverySummary.delivered}/${updated.deliverySummary.total} productos entregados`
          : `${current.status} → ${nextStatus}`,
      details: `${updated.areaName} · ${historyNote}`
    });

    if (updated.requesterId != null && updated.requesterId !== user.id) {
      void pushService
        .sendToUsers([updated.requesterId], {
          title: `Solicitud #${updated.id}: ${nextStatus}`,
          body: truncate(historyNote || itemsSummary(updated), 100),
          url: '/requests',
          tag: `request-status-${updated.id}`,
          type: 'request:updated',
          requestId: updated.id,
          status: nextStatus
        })
        .catch((error) => console.error('[push] notifyDeliveryUpdated:', error));
    }

    return updated;
  },

  listHistory(user, id) {
    const request = this.getById(user, id);
    const raw = requestModel.listHistory(request.id);
    const nowMs = Date.now();
    return raw.map((entry, index) => {
      const startMs = new Date(entry.createdAt).getTime();
      const nextEntry = raw[index + 1];
      const endMs = nextEntry ? new Date(nextEntry.createdAt).getTime() : nowMs;
      const durationMs =
        Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, endMs - startMs) : 0;
      return {
        ...entry,
        durationMs,
        isCurrent: index === raw.length - 1
      };
    });
  },

  getReminderConfig() {
    const saved = settingsModel.getJson(REMINDER_SETTING_KEY, { ...DEFAULT_REMINDER_CONFIG });
    const value = saved.value || DEFAULT_REMINDER_CONFIG;
    return {
      enabled: value.enabled !== false,
      time: typeof value.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.time)
        ? value.time
        : DEFAULT_REMINDER_CONFIG.time,
      updatedByName: saved.updatedByName,
      updatedAt: saved.updatedAt
    };
  },

  updateReminderConfig(user, { enabled, time }) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden configurar la alerta diaria.');
    }
    settingsModel.setJson(REMINDER_SETTING_KEY, { enabled: Boolean(enabled), time }, {
      updatedById: user.id,
      updatedByName: user.name
    });
    const config = this.getReminderConfig();
    emitReminderConfigUpdated(config);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'reminder_config.updated',
      tone: 'teal',
      entityType: 'reminder_config',
      title: 'Alerta diaria de seguimiento actualizada',
      changeSummary: config.enabled ? `Activa · ${config.time}` : 'Desactivada',
      details: config.enabled
        ? `Notificación Push diaria programada a las ${config.time} cuando haya compras para hoy o atrasadas.`
        : 'Las notificaciones automáticas diarias fueron pausadas.'
    });
    return config;
  },

  todaySummary(user = null) {
    const today = todayDateOnly();
    const activeRequests = requestModel.listActiveForSchedule({
      excludeStatuses: [...TERMINAL_SCHEDULE_STATUSES],
      limit: 150
    });

    const overdueRequests = [];
    const dueTodayRequests = [];
    const upcomingRequests = [];

    for (const req of activeRequests) {
      if (req.requestDate < today) overdueRequests.push(req);
      else if (req.requestDate === today) dueTodayRequests.push(req);
      else upcomingRequests.push(req);
    }

    const allPendingApprovals = requestModel.listPendingApprovals(50);
    const pendingApprovals = user
      ? allPendingApprovals.filter(
          (req) =>
            !req.approvalTargetId ||
            req.approvalTargetId === user.id ||
            user.role === ROLES.ADMIN ||
            user.role === ROLES.COMPRAS
        )
      : allPendingApprovals;

    const dailyTodayAll = dailyShoppingModel.listByDate(today);
    const dailyTodayPending = dailyTodayAll.filter((item) => !item.completed && !item.cancelled);
    const dailyTodayCompleted = dailyTodayAll.filter((item) => item.completed).length;
    const dailyUpcoming = dailyShoppingModel.listUpcoming(today, 20);
    const receiptIssues = requestModel.listReceiptIssues(30);

    const overdue = overdueRequests.length;
    const dueToday = dueTodayRequests.length;
    const dailyPending = dailyTodayPending.length;
    const upcoming = upcomingRequests.length + dailyUpcoming.length;
    const pendingApprovalsCount = pendingApprovals.length;
    const receiptIssuesCount = receiptIssues.length;

    const urgentRequestIds = new Set([
      ...overdueRequests.map((r) => r.id),
      ...dueTodayRequests.map((r) => r.id),
      ...receiptIssues.map((r) => r.id),
      ...(user && isApproverRole(user.role) ? pendingApprovals.map((r) => r.id) : [])
    ]);

    return {
      today,
      generatedAt: new Date().toISOString(),
      reminderConfig: this.getReminderConfig(),
      counts: {
        overdue,
        dueToday,
        dailyTodayPending: dailyPending,
        dailyTodayCompleted,
        upcoming,
        pendingApprovals: pendingApprovalsCount,
        receiptIssues: receiptIssuesCount,
        urgentTotal: urgentRequestIds.size + dailyPending
      },
      receiptIssues,
      pendingApprovals,
      overdueRequests,
      dueTodayRequests,
      upcomingRequests: upcomingRequests.slice(0, 20),
      dailyToday: dailyTodayAll,
      dailyUpcoming
    };
  },

  requestApproval(user, id, { targetApproverId = null, note = '' } = {}) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden solicitar autorización.');
    }

    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    if (TERMINAL_STATUS_SET.has(current.status)) {
      throw badRequest('No puedes solicitar autorización para una solicitud ya cerrada.');
    }
    if (current.approvalStatus === APPROVAL_STATUS.PENDING) {
      throw badRequest('Esta solicitud ya está esperando autorización.');
    }

    let targetId = null;
    let targetName = 'Todos los autorizadores';
    let recipientIds = [];

    if (targetApproverId != null) {
      const target = userModel.findById(targetApproverId);
      if (!target || !target.active || !isApproverRole(target.role)) {
        throw badRequest('Selecciona un usuario Autorizador o Administrador activo.');
      }
      targetId = target.id;
      targetName = target.name;
      recipientIds = [target.id];
    } else {
      recipientIds = userModel.listApproverIds({ includeAdminsFallback: true });
      if (recipientIds.length === 0) {
        throw badRequest('No hay usuarios Autorizadores ni Administradores activos para recibir la solicitud.');
      }
    }

    const cleanNote = String(note || '').trim();
    const updated = requestModel.updateApproval(id, {
      approvalStatus: APPROVAL_STATUS.PENDING,
      approvalRequestedById: user.id,
      approvalRequestedByName: user.name,
      approvalRequestedAt: nowIso(),
      approvalTargetId: targetId,
      approvalTargetName: targetName,
      approvalRequestNote: cleanNote,
      approvalDecidedById: null,
      approvalDecidedByName: '',
      approvalDecidedAt: null,
      approvalDecisionNote: ''
    });

    const historyNote = cleanNote
      ? `Solicitó autorización a ${targetName}: ${cleanNote}`
      : `Solicitó autorización de compra a ${targetName}`;

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: current.status,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    emitRequestUpdated(updated, current.status);
    emitApprovalRequested(updated, recipientIds);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: 'request.approval_requested',
      tone: 'amber',
      entityType: 'request',
      entityId: id,
      title: `Autorización solicitada · Solicitud #${id}`,
      changeSummary: `Para: ${targetName}`,
      details: cleanNote || `${updated.areaName} · ${truncate(itemsSummary(updated), 140)}`
    });

    const pushRecipients = recipientIds.filter((uid) => uid !== user.id);
    if (pushRecipients.length > 0) {
      void pushService
        .sendToUsers(pushRecipients, {
          title: `Autorización requerida · Pedido #${updated.id}`,
          body: truncate(
            `${updated.areaName}: ${cleanNote || itemsSummary(updated)}`,
            120
          ),
          url: '/today',
          tag: `approval-request-${updated.id}`,
          type: 'request:approval-requested',
          requestId: updated.id,
          urgency: 'high'
        })
        .catch((error) => console.error('[push] notifyApprovalRequested:', error));
    }

    return updated;
  },

  cancelApprovalRequest(user, id) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('No tienes permiso para cancelar la solicitud de autorización.');
    }
    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    if (current.approvalStatus !== APPROVAL_STATUS.PENDING) {
      throw badRequest('Esta solicitud no tiene una autorización pendiente.');
    }

    const updated = requestModel.updateApproval(id, {
      approvalStatus: APPROVAL_STATUS.NONE,
      approvalRequestedById: null,
      approvalRequestedByName: '',
      approvalRequestedAt: null,
      approvalTargetId: null,
      approvalTargetName: '',
      approvalRequestNote: ''
    });

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: current.status,
      changedById: user.id,
      changedByName: user.name,
      note: 'Solicitud de autorización cancelada'
    });

    emitRequestUpdated(updated, current.status);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: 'request.approval_cancelled',
      tone: 'neutral',
      entityType: 'request',
      entityId: id,
      title: `Autorización cancelada · Solicitud #${id}`,
      changeSummary: 'Se retiró la solicitud de autorización',
      details: updated.areaName
    });

    return updated;
  },

  decideApproval(user, id, { decision, note = '' }) {
    if (!isApproverRole(user.role)) {
      throw forbidden('Solo un Autorizador o Administrador puede aprobar o rechazar compras.');
    }

    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    if (TERMINAL_STATUS_SET.has(current.status)) {
      throw badRequest('Esta solicitud ya está cerrada.');
    }

    const cleanNote = String(note || '').trim();
    const isApproved = decision === APPROVAL_STATUS.APPROVED;
    const autoMovedToQuote = isApproved && current.status === REQUEST_STATUS.NO_PROCESADO;
    const nextStatus = isApproved
      ? autoMovedToQuote
        ? REQUEST_STATUS.EN_COTIZACION
        : current.status
      : REQUEST_STATUS.NO_AUTORIZADO;

    const updated = requestModel.updateApproval(id, {
      approvalStatus: isApproved ? APPROVAL_STATUS.APPROVED : APPROVAL_STATUS.REJECTED,
      approvalDecidedById: user.id,
      approvalDecidedByName: user.name,
      approvalDecidedAt: nowIso(),
      approvalDecisionNote: cleanNote,
      status: nextStatus
    });

    const historyNote = isApproved
      ? cleanNote
        ? `Compra autorizada por ${user.name}: ${cleanNote}`
        : autoMovedToQuote
          ? `Compra autorizada por ${user.name} · pasó automáticamente a En cotización`
          : `Compra autorizada por ${user.name}`
      : cleanNote
        ? `Compra no autorizada por ${user.name}: ${cleanNote}`
        : `Compra no autorizada por ${user.name}`;

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: nextStatus,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    const comprasIds = userModel.listComprasIds();
    const notifyIds = [
      ...new Set([
        current.approvalRequestedById,
        current.assignedToId,
        ...comprasIds
      ].filter((uid) => uid != null && uid !== user.id))
    ];

    emitRequestUpdated(updated, current.status);
    emitApprovalDecided(updated, decision, notifyIds);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: isApproved ? 'request.approved' : 'request.rejected',
      tone: isApproved ? 'green' : 'red',
      entityType: 'request',
      entityId: id,
      title: isApproved
        ? `Compra autorizada · Solicitud #${id}`
        : `Compra no autorizada · Solicitud #${id}`,
      changeSummary: isApproved
        ? autoMovedToQuote
          ? `Autorizada · ${current.status} → ${nextStatus}`
          : 'Autorizada para compra'
        : `${current.status} → ${nextStatus}`,
      details: cleanNote || `${updated.areaName} · ${truncate(itemsSummary(updated), 140)}`
    });

    const pushIds = [
      ...new Set([
        ...notifyIds,
        ...(!isApproved && updated.requesterId && updated.requesterId !== user.id
          ? [updated.requesterId]
          : [])
      ])
    ];

    if (pushIds.length > 0) {
      void pushService
        .sendToUsers(pushIds, {
          title: isApproved
            ? `Se autorizó la compra del pedido #${updated.id}`
            : `Pedido #${updated.id} no autorizado`,
          body: truncate(
            isApproved
              ? `${user.name} autorizó ${updated.areaName}: ${cleanNote || itemsSummary(updated)}`
              : `${user.name} rechazó ${updated.areaName}${cleanNote ? `: ${cleanNote}` : ''}`,
            120
          ),
          url: '/today',
          tag: `approval-decision-${updated.id}`,
          type: 'request:approval-decided',
          requestId: updated.id,
          decision,
          urgency: 'high'
        })
        .catch((error) => console.error('[push] notifyApprovalDecided:', error));
    }

    return { request: updated, autoMovedToQuote };
  },

  confirmReceipt(user, id, { status, note = '' }) {
    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    assertCanView(user, current);

    const cleanNote = String(note || '').trim();

    if (status === RECEIPT_STATUS.NONE) {
      if (!isPurchasingRole(user.role)) {
        throw forbidden('Solo Compras o un administrador pueden marcar una incidencia como resuelta.');
      }
      if (current.receiptStatus !== RECEIPT_STATUS.ISSUE) {
        throw badRequest('Esta solicitud no tiene una incidencia de entrega activa.');
      }
      const updated = requestModel.updateReceipt(id, {
        receiptStatus: RECEIPT_STATUS.NONE,
        userId: null,
        userName: '',
        confirmedAt: null,
        note: ''
      });
      const historyNote = cleanNote
        ? `Incidencia resuelta por ${user.name}: ${cleanNote}`
        : `Incidencia de entrega marcada como resuelta por ${user.name}`;
      requestModel.addHistory({
        requestId: id,
        fromStatus: current.status,
        toStatus: current.status,
        changedById: user.id,
        changedByName: user.name,
        note: historyNote
      });
      emitRequestUpdated(updated, current.status);
      emitReceiptUpdated(updated, RECEIPT_STATUS.NONE, user.name);
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.STATUS,
        action: 'request.receipt_issue_resolved',
        tone: 'teal',
        entityType: 'request',
        entityId: id,
        title: `Incidencia resuelta · Solicitud #${id}`,
        changeSummary: 'Lista para confirmar recibido',
        details: cleanNote || updated.areaName
      });
      if (updated.requesterId && updated.requesterId !== user.id) {
        void pushService
          .sendToUsers([updated.requesterId], {
            title: `Incidencia atendida · Pedido #${updated.id}`,
            body: truncate(cleanNote || 'Compras atendió tu reporte. Ya puedes confirmar recibido.', 110),
            url: '/requests',
            tag: `receipt-resolved-${updated.id}`,
            type: 'request:receipt-updated',
            requestId: updated.id
          })
          .catch((error) => console.error('[push] notifyReceiptResolved:', error));
      }
      return updated;
    }

    const belongsToArea = user.areaId != null && current.areaId === user.areaId;
    if (!belongsToArea && !isApproverRole(user.role)) {
      throw forbidden('Solo el departamento solicitante (o un administrador) puede confirmar la recepción.');
    }

    const hasDelivered = (current.deliverySummary?.delivered ?? 0) > 0;
    if (!RECEIPT_ELIGIBLE_STATUSES.has(current.status) && !hasDelivered) {
      throw badRequest('Solo puedes confirmar recibido cuando Compras ya haya realizado una entrega parcial o total.');
    }

    if (status === RECEIPT_STATUS.ISSUE && cleanNote.length < 3) {
      throw badRequest('Describe brevemente qué producto faltó o llegó dañado.');
    }

    const updated = requestModel.updateReceipt(id, {
      receiptStatus: status,
      userId: user.id,
      userName: user.name,
      confirmedAt: nowIso(),
      note: cleanNote
    });

    const isConfirmed = status === RECEIPT_STATUS.CONFIRMED;
    const historyNote = isConfirmed
      ? cleanNote
        ? `Recibido confirmado por ${user.name} (${current.areaName}): ${cleanNote}`
        : `Recibido confirmado por ${user.name} (${current.areaName})`
      : `Faltante / daño reportado por ${user.name} (${current.areaName}): ${cleanNote}`;

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: current.status,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    emitRequestUpdated(updated, current.status);
    emitReceiptUpdated(updated, status, user.name);
    emitReportUpdated();
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.STATUS,
      action: isConfirmed ? 'request.receipt_confirmed' : 'request.receipt_issue',
      tone: isConfirmed ? 'green' : 'red',
      entityType: 'request',
      entityId: id,
      title: isConfirmed
        ? `Recibido confirmado · Solicitud #${id}`
        : `Faltante/daño reportado · Solicitud #${id}`,
      changeSummary: `${updated.areaName} · ${user.name}`,
      details: cleanNote || truncate(itemsSummary(updated), 140)
    });

    const staffIds = userModel.listPurchasingStaffIds().filter((uid) => uid !== user.id);
    if (staffIds.length > 0) {
      void pushService
        .sendToUsers(staffIds, {
          title: isConfirmed
            ? `Recibido confirmado · Pedido #${updated.id}`
            : `Faltante / daño en pedido #${updated.id}`,
          body: truncate(
            isConfirmed
              ? `${updated.areaName} (${user.name}) confirmó de recibido${cleanNote ? `: ${cleanNote}` : ''}`
              : `${updated.areaName} (${user.name}): ${cleanNote}`,
            120
          ),
          url: isConfirmed ? '/requests' : '/today',
          tag: `receipt-${status}-${updated.id}`,
          type: 'request:receipt-updated',
          requestId: updated.id,
          urgency: isConfirmed ? 'normal' : 'high'
        })
        .catch((error) => console.error('[push] notifyReceiptUpdated:', error));
    }

    return updated;
  },

  nudgeRequest(user, id, { note = '' } = {}) {
    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');
    assertCanView(user, current);

    if (TERMINAL_STATUS_SET.has(current.status)) {
      throw badRequest('No puedes enviar seguimiento sobre una solicitud ya cerrada.');
    }

    if (current.lastNudgeAt) {
      const elapsed = Date.now() - new Date(current.lastNudgeAt).getTime();
      if (Number.isFinite(elapsed) && elapsed < NUDGE_COOLDOWN_MS) {
        const remainingMin = Math.max(1, Math.ceil((NUDGE_COOLDOWN_MS - elapsed) / 60_000));
        throw badRequest(
          `Ya se envió un recordatorio recientemente. Podrás reenviar otro en ${remainingMin} min.`
        );
      }
    }

    const cleanNote = String(note || '').trim();
    const updated = requestModel.recordNudge(id, {
      userId: user.id,
      userName: user.name,
      note: cleanNote
    });

    const historyNote = cleanNote
      ? `Seguimiento solicitado por ${user.name} (${current.areaName}): ${cleanNote}`
      : `Seguimiento solicitado por ${user.name} (${current.areaName}) · requiere atención de Compras`;

    requestModel.addHistory({
      requestId: id,
      fromStatus: current.status,
      toStatus: current.status,
      changedById: user.id,
      changedByName: user.name,
      note: historyNote
    });

    emitRequestUpdated(updated, current.status);
    emitRequestNudged(updated, user.name, cleanNote);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.REQUESTS,
      action: 'request.nudged',
      tone: 'amber',
      entityType: 'request',
      entityId: id,
      title: `Seguimiento solicitado · Solicitud #${id}`,
      changeSummary: `${updated.areaName} · aviso #${updated.nudgeCount}`,
      details: cleanNote || truncate(itemsSummary(updated), 140)
    });

    const staffIds = userModel.listPurchasingStaffIds().filter((uid) => uid !== user.id);
    if (staffIds.length > 0) {
      void pushService
        .sendToUsers(staffIds, {
          title: `Seguimiento · Pedido #${updated.id} (${updated.areaName})`,
          body: truncate(
            cleanNote
              ? `${user.name}: ${cleanNote}`
              : `${user.name} solicita seguimiento: ${itemsSummary(updated)}`,
            120
          ),
          url: '/today',
          tag: `request-nudge-${updated.id}`,
          type: 'request:nudged',
          requestId: updated.id,
          urgency: 'high'
        })
        .catch((error) => console.error('[push] notifyRequestNudged:', error));
    }

    return updated;
  },

  updateSupplier(user, id, { supplierContact, supplierDetails, notes }) {
    if (!isPurchasingRole(user.role)) {
      throw forbidden('Solo Compras o un administrador pueden registrar proveedor o cotización.');
    }
    const current = requestModel.findById(id);
    if (!current) throw notFound('Solicitud no encontrada.');

    const nextContact = supplierContact !== undefined ? supplierContact : current.supplierContact;
    const nextDetails = supplierDetails !== undefined ? supplierDetails : current.supplierDetails;
    const nextNotes = notes !== undefined ? notes : current.notes;

    const hasQuoteData = Boolean(nextContact.trim() || nextDetails.trim() || nextNotes.trim());
    const autoMovedToQuote = current.status === REQUEST_STATUS.NO_PROCESADO && hasQuoteData;
    const nextStatus = autoMovedToQuote ? REQUEST_STATUS.EN_COTIZACION : current.status;

    const updated = requestModel.updateSupplier(id, {
      supplierContact: nextContact,
      supplierDetails: nextDetails,
      notes: nextNotes,
      status: nextStatus
    });

    if (autoMovedToQuote) {
      const autoNote = nextDetails.trim() || nextContact.trim()
        ? `Proveedor registrado (${nextDetails.trim() || nextContact.trim()}) · pasó automáticamente a En cotización`
        : 'Datos de cotización registrados · pasó automáticamente a En cotización';
      requestModel.addHistory({
        requestId: id,
        fromStatus: current.status,
        toStatus: nextStatus,
        changedById: user.id,
        changedByName: user.name,
        note: autoNote
      });
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.STATUS,
        action: 'request.status_changed',
        tone: 'violet',
        entityType: 'request',
        entityId: id,
        title: `Cotización iniciada · Solicitud #${id}`,
        changeSummary: `${current.status} → ${nextStatus}`,
        details: `${updated.areaName} · ${autoNote}`
      });
    } else {
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.REQUESTS,
        action: 'request.updated',
        tone: 'cyan',
        entityType: 'request',
        entityId: id,
        title: `Proveedor/notas actualizados · Solicitud #${id}`,
        changeSummary: nextDetails.trim() || nextContact.trim() || 'Observaciones actualizadas',
        details: updated.areaName
      });
    }

    emitRequestUpdated(updated, current.status);
    emitReportUpdated();

    if (autoMovedToQuote && updated.requesterId != null && updated.requesterId !== user.id) {
      void pushService
        .sendToUsers([updated.requesterId], {
          title: `Solicitud #${updated.id}: ${nextStatus}`,
          body: truncate(itemsSummary(updated), 100),
          url: '/requests',
          tag: `request-status-${updated.id}`,
          type: 'request:updated',
          requestId: updated.id,
          status: nextStatus
        })
        .catch((error) => console.error('[push] notifySupplierAutoQuote:', error));
    }

    return { request: updated, autoMovedToQuote };
  }
};

export { REQUEST_STATUS };
