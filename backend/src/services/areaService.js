import { areaModel } from '../models/areaModel.js';
import { badRequest, conflict, notFound } from '../utils/AppError.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';
import { emitAreaChanged } from './socketService.js';

function assertUniqueName(name, exceptId = null) {
  const existing = areaModel.findByName(name);
  if (existing && existing.id !== exceptId) {
    throw conflict('Ya existe un área con ese nombre.');
  }
}

export const areaService = {
  list({ includeInactive = false } = {}) {
    return areaModel.list({ includeInactive });
  },

  create(data, actor = null) {
    assertUniqueName(data.name);
    const area = areaModel.create(data);
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'area.created',
      tone: 'teal',
      entityType: 'area',
      entityId: area.id,
      title: `Área creada · ${area.name}`,
      changeSummary: area.isPurchasing ? 'Tipo: Área de Compras' : 'Tipo: Área operativa',
      details: area.description || 'Nueva área disponible en el catálogo.'
    });
    emitAreaChanged({ action: 'created', area });
    return area;
  },

  update(id, data, actor = null) {
    const current = areaModel.findById(id);
    if (!current) throw notFound('Área no encontrada.');
    if (data.name !== undefined) assertUniqueName(data.name, id);
    const area = areaModel.update(id, data);
    const changes = [];
    if (data.name !== undefined && data.name !== current.name) {
      changes.push(`Nombre: ${current.name} → ${area.name}`);
    }
    if (data.active !== undefined && data.active !== current.active) {
      changes.push(area.active ? 'Activada' : 'Desactivada');
    }
    if (data.isPurchasing !== undefined && data.isPurchasing !== current.isPurchasing) {
      changes.push(area.isPurchasing ? 'Marcada como Compras' : 'Área operativa');
    }
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'area.updated',
      tone: 'cyan',
      entityType: 'area',
      entityId: area.id,
      title: `Área editada · ${area.name}`,
      changeSummary: changes.join(' · ') || 'Datos actualizados',
      details: area.description || ''
    });
    emitAreaChanged({ action: 'updated', area });
    return area;
  },

  remove(id, actor = null) {
    const current = areaModel.findById(id);
    if (!current) throw notFound('Área no encontrada.');
    const removed = areaModel.remove(id);
    if (!removed) throw badRequest('No se pudo eliminar el área.');
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'area.deleted',
      tone: 'red',
      entityType: 'area',
      entityId: id,
      title: `Área eliminada · ${current.name}`,
      changeSummary: 'Eliminada del catálogo',
      details: current.description || ''
    });
    emitAreaChanged({ action: 'deleted', id, areaName: current.name });
    return { id };
  }
};
