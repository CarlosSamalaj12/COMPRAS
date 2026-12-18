import {
  DEFAULT_ARCHIVED_STATUSES,
  DEFAULT_REQUEST_STATUS,
  REQUEST_STATUS,
  REQUEST_STATUS_VALUES,
  ROLES
} from '../config/constants.js';
import { areaModel } from '../models/areaModel.js';
import { requestModel } from '../models/requestModel.js';
import { settingsModel } from '../models/settingsModel.js';
import { userModel } from '../models/userModel.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { pushService } from './pushService.js';
import {
  emitArchiveConfigUpdated,
  emitReportUpdated,
  emitRequestCreated,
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
  return role === ROLES.COMPRAS || role === ROLES.ADMIN;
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
    const filters = { ...baseFilters, status: query.status || undefined };

    if (!filters.status) {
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
    const areaId = user.areaId != null ? user.areaId : user.role === ROLES.ADMIN ? payload.areaId : null;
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
    return requestModel.listHistory(request.id);
  }
};

export { REQUEST_STATUS };
