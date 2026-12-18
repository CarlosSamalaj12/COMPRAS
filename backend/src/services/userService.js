import { ROLES } from '../config/constants.js';
import { areaModel } from '../models/areaModel.js';
import { userModel } from '../models/userModel.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/AppError.js';
import { passwordService } from './authService.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';
import { emitUserDeleted, emitUserUpdated } from './socketService.js';

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function assertUniqueEmail(email, exceptId = null) {
  const existing = userModel.findByEmail(email);
  if (existing && existing.id !== exceptId) throw conflict('Ya existe un usuario con ese correo.');
}

function isAdminRole(role) {
  return role === ROLES.ADMIN || role === ROLES.AUTORIZADOR;
}

function resolveAreaForRole(role, areaId) {
  if (areaId == null) {
    if (isAdminRole(role)) return null;
    throw badRequest('Debes asignar un área de uso al usuario.');
  }

  const area = areaModel.findById(areaId);
  if (!area) throw badRequest('El área seleccionada no existe.');
  if (!area.active) throw badRequest('El área seleccionada está inactiva.');

  if (role === ROLES.COMPRAS && !area.isPurchasing) {
    throw badRequest('Un encargado de compras debe pertenecer a un área de compras (destino de pedidos).');
  }
  return area;
}

export const userService = {
  list(filters) {
    return userModel.list(filters);
  },

  listAssignees(areaId = null) {
    return userModel.listAssignees(areaId);
  },

  async create(data, actor = null) {
    const email = normalizeEmail(data.email);
    assertUniqueEmail(email);
    const role = data.role || ROLES.SOLICITANTE;
    resolveAreaForRole(role, data.areaId ?? null);

    const passwordHash = await passwordService.hash(data.password);
    const created = userModel.create({
      name: data.name,
      email,
      passwordHash,
      role,
      areaId: data.areaId ?? null,
      active: data.active ?? true
    });
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'user.created',
      tone: 'teal',
      entityType: 'user',
      entityId: created.id,
      title: `Usuario creado · ${created.name}`,
      changeSummary: `Rol: ${created.role}${created.areaName ? ` · ${created.areaName}` : ''}`,
      details: created.email
    });
    emitUserUpdated(created);
    return created;
  },

  async update(id, data, actor) {
    const current = userModel.findById(id);
    if (!current) throw notFound('Usuario no encontrado.');

    const nextRole = data.role ?? current.role;
    const nextActive = data.active ?? current.active;
    const nextAreaId = data.areaId !== undefined ? data.areaId : current.areaId;

    if (actor.id === id) {
      if (nextRole !== current.role) throw forbidden('No puedes cambiar tu propio rol.');
      if (nextActive !== current.active) throw forbidden('No puedes desactivar tu propio usuario.');
    }

    if (isAdminRole(current.role) && current.active && (!isAdminRole(nextRole) || !nextActive)) {
      if (userModel.countActiveAdmins() <= 1) {
        throw conflict('Debe existir al menos un administrador activo.');
      }
    }

    const email = data.email !== undefined ? normalizeEmail(data.email) : current.email;
    assertUniqueEmail(email, id);
    resolveAreaForRole(nextRole, nextAreaId);

    const fields = {
      name: data.name ?? current.name,
      email,
      role: nextRole,
      areaId: nextAreaId,
      active: nextActive
    };
    if (data.password) fields.passwordHash = await passwordService.hash(data.password);

    const updated = userModel.update(id, fields);
    const changes = [];
    if (updated.name !== current.name) changes.push(`Nombre: ${current.name} → ${updated.name}`);
    if (updated.role !== current.role) changes.push(`Rol: ${current.role} → ${updated.role}`);
    if (updated.areaName !== current.areaName) {
      changes.push(`Área: ${current.areaName || 'Sin área'} → ${updated.areaName || 'Sin área'}`);
    }
    if (updated.active !== current.active) changes.push(updated.active ? 'Activado' : 'Desactivado');
    if (data.password) changes.push('Contraseña actualizada');
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'user.updated',
      tone: 'cyan',
      entityType: 'user',
      entityId: updated.id,
      title: `Usuario editado · ${updated.name}`,
      changeSummary: changes.slice(0, 2).join(' · ') || 'Datos actualizados',
      details: updated.email
    });
    emitUserUpdated(updated);
    return updated;
  },

  remove(id, actor) {
    const current = userModel.findById(id);
    if (!current) throw notFound('Usuario no encontrado.');
    if (actor.id === id) throw forbidden('No puedes eliminar tu propio usuario.');
    if (isAdminRole(current.role) && current.active && userModel.countActiveAdmins() <= 1) {
      throw conflict('Debe existir al menos un administrador activo.');
    }
    userModel.remove(id);
    activityService.record(actor, {
      category: ACTIVITY_CATEGORIES.ADMIN,
      action: 'user.deleted',
      tone: 'red',
      entityType: 'user',
      entityId: id,
      title: `Usuario eliminado · ${current.name}`,
      changeSummary: `Rol: ${current.role}`,
      details: current.email
    });
    emitUserDeleted(id);
    return { id };
  }
};
