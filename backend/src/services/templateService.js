import { ROLES } from '../config/constants.js';
import { areaModel } from '../models/areaModel.js';
import { templateModel } from '../models/templateModel.js';
import { badRequest, forbidden, notFound } from '../utils/AppError.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';
import { emitTemplateChanged } from './socketService.js';

function isStaffRole(role) {
  return role === ROLES.ADMIN || role === ROLES.AUTORIZADOR || role === ROLES.COMPRAS;
}

export const templateService = {
  list(user, { areaId = null } = {}) {
    if (!isStaffRole(user.role)) {
      if (user.areaId == null) return [];
      return templateModel.list({ areaId: user.areaId });
    }
    return templateModel.list({ areaId: areaId ?? null });
  },

  create(user, payload) {
    const targetAreaId = isStaffRole(user.role)
      ? payload.areaId ?? user.areaId
      : user.areaId;

    if (targetAreaId == null) {
      throw badRequest('Selecciona un departamento para guardar esta lista frecuente.');
    }

    const area = areaModel.findById(targetAreaId);
    if (!area || !area.active) {
      throw badRequest('El departamento seleccionado no existe o está inactivo.');
    }

    const items = (payload.items || []).map((item) => ({
      quantity: Number(item.quantity),
      description: String(item.description).trim()
    }));

    const created = templateModel.create({
      areaId: area.id,
      areaName: area.name,
      name: payload.name.trim(),
      items,
      supplierContact: payload.supplierContact ?? '',
      supplierDetails: payload.supplierDetails ?? '',
      notes: payload.notes ?? '',
      createdById: user.id,
      createdByName: user.name
    });

    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.REQUESTS,
      action: 'template.created',
      tone: 'teal',
      entityType: 'template',
      entityId: created.id,
      title: `Lista frecuente creada · ${created.name}`,
      changeSummary: `${created.areaName} · ${created.items.length} productos`,
      details: created.items
        .slice(0, 3)
        .map((i) => `${i.quantity}× ${i.description}`)
        .join(', ')
    });
    emitTemplateChanged({ action: 'created', areaId: created.areaId, template: created });
    return created;
  },

  update(user, id, payload) {
    const current = templateModel.findById(id);
    if (!current) throw notFound('Lista frecuente no encontrada.');
    if (!isStaffRole(user.role) && current.areaId !== user.areaId) {
      throw forbidden('Solo puedes editar listas frecuentes de tu departamento.');
    }

    const updated = templateModel.update(id, {
      name: payload.name !== undefined ? payload.name.trim() : current.name,
      items:
        payload.items !== undefined
          ? payload.items.map((item) => ({
              quantity: Number(item.quantity),
              description: String(item.description).trim()
            }))
          : current.items,
      supplierContact: payload.supplierContact !== undefined ? payload.supplierContact : current.supplierContact,
      supplierDetails: payload.supplierDetails !== undefined ? payload.supplierDetails : current.supplierDetails,
      notes: payload.notes !== undefined ? payload.notes : current.notes
    });

    emitTemplateChanged({ action: 'updated', areaId: updated.areaId, template: updated });
    return updated;
  },

  remove(user, id) {
    const current = templateModel.findById(id);
    if (!current) throw notFound('Lista frecuente no encontrada.');
    if (!isStaffRole(user.role) && current.areaId !== user.areaId) {
      throw forbidden('Solo puedes eliminar listas frecuentes de tu departamento.');
    }

    templateModel.remove(id);
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.REQUESTS,
      action: 'template.deleted',
      tone: 'dark',
      entityType: 'template',
      entityId: id,
      title: `Lista frecuente eliminada · ${current.name}`,
      changeSummary: current.areaName,
      details: `${current.items.length} productos`
    });
    emitTemplateChanged({ action: 'deleted', areaId: current.areaId, id });
    return { id };
  }
};
