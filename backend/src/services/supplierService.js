import { supplierModel } from '../models/supplierModel.js';
import { conflict, notFound } from '../utils/AppError.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';
import { emitSupplierChanged } from './socketService.js';

export const supplierService = {
  list({ includeInactive = false } = {}) {
    return supplierModel.list({ includeInactive });
  },

  create(data, actor) {
    const name = data.name.trim();
    if (supplierModel.findByName(name)) {
      throw conflict('Ya existe un proveedor con ese nombre.');
    }
    const created = supplierModel.create({
      name,
      phone: data.phone ?? '',
      category: data.category ?? '',
      notes: data.notes ?? '',
      active: data.active ?? true,
      createdById: actor?.id ?? null,
      createdByName: actor?.name ?? ''
    });
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'supplier.created',
      tone: 'teal',
      entityType: 'supplier',
      entityId: created.id,
      title: `Proveedor creado · ${created.name}`,
      changeSummary: [created.category, created.phone].filter(Boolean).join(' · ') || 'Proveedor registrado',
      details: created.notes
    });
    emitSupplierChanged({ action: 'created', supplier: created });
    return created;
  },

  update(id, data, actor) {
    const current = supplierModel.findById(id);
    if (!current) throw notFound('Proveedor no encontrado.');

    if (data.name !== undefined) {
      const existing = supplierModel.findByName(data.name.trim());
      if (existing && existing.id !== id) {
        throw conflict('Ya existe otro proveedor con ese nombre.');
      }
    }

    const updated = supplierModel.update(id, {
      name: data.name !== undefined ? data.name.trim() : current.name,
      phone: data.phone !== undefined ? data.phone : current.phone,
      category: data.category !== undefined ? data.category : current.category,
      notes: data.notes !== undefined ? data.notes : current.notes,
      active: data.active !== undefined ? data.active : current.active
    });

    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'supplier.updated',
      tone: 'cyan',
      entityType: 'supplier',
      entityId: updated.id,
      title: `Proveedor actualizado · ${updated.name}`,
      changeSummary: [updated.category, updated.phone].filter(Boolean).join(' · ') || 'Datos actualizados',
      details: updated.active ? 'Activo' : 'Inactivo'
    });
    emitSupplierChanged({ action: 'updated', supplier: updated });
    return updated;
  },

  remove(id, actor) {
    const current = supplierModel.findById(id);
    if (!current) throw notFound('Proveedor no encontrado.');
    supplierModel.remove(id);
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'supplier.deleted',
      tone: 'red',
      entityType: 'supplier',
      entityId: id,
      title: `Proveedor eliminado · ${current.name}`,
      changeSummary: current.category || 'Catálogo de proveedores',
      details: current.phone
    });
    emitSupplierChanged({ action: 'deleted', id });
    return { id };
  }
};
