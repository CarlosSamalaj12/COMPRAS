import { dailyShoppingModel } from '../models/dailyShoppingModel.js';
import { AppError, notFound } from '../utils/AppError.js';
import { todayDateOnly } from '../utils/dates.js';
import { emitDailyChanged } from './socketService.js';
import { ACTIVITY_CATEGORIES, activityService } from './activityService.js';

function isPastDate(date) {
  return date < todayDateOnly();
}

function assertEditableDate(date) {
  if (isPastDate(date)) {
    throw new AppError(
      403,
      'DAILY_PAST_READONLY',
      'Las compras de fechas pasadas no se pueden modificar; solo se pueden consultar.'
    );
  }
}

function summarize(date, items) {
  const completed = items.filter((item) => item.completed).length;
  const cancelled = items.filter((item) => item.cancelled).length;
  return {
    date,
    items,
    total: items.length,
    pending: items.length - completed - cancelled,
    completed,
    cancelled
  };
}

export const dailyShoppingService = {
  list(date = todayDateOnly()) {
    return summarize(date, dailyShoppingModel.listByDate(date));
  },

  create(user, payload) {
    const shoppingDate = payload.date ?? todayDateOnly();
    if (isPastDate(shoppingDate)) {
      throw new AppError(400, 'DAILY_DATE_PAST', 'Solo puedes agregar compras para hoy o fechas futuras.');
    }
    const item = dailyShoppingModel.create({
      title: payload.title,
      quantity: payload.quantity ?? '',
      notes: payload.notes ?? '',
      shoppingDate,
      createdById: user.id,
      createdByName: user.name
    });
    emitDailyChanged({ action: 'created', date: shoppingDate, item });
    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.DAILY,
      action: 'daily.created',
      tone: 'teal',
      entityType: 'daily_item',
      entityId: item.id,
      title: `Nueva compra del día · ${item.title}`,
      changeSummary: `Fecha: ${shoppingDate}${item.quantity ? ` · Cant: ${item.quantity}` : ''}`,
      details: item.notes ? `Nota: ${item.notes}` : 'Agregada a la lista puntual del día.'
    });
    return item;
  },

  update(user, id, payload) {
    const current = dailyShoppingModel.findById(id);
    if (!current) throw notFound('Compra del día no encontrada.');
    assertEditableDate(current.shoppingDate);

    const fields = {};
    if (payload.title !== undefined) fields.title = payload.title;
    if (payload.quantity !== undefined) fields.quantity = payload.quantity;
    if (payload.notes !== undefined) fields.notes = payload.notes;
    if (payload.date !== undefined) {
      assertEditableDate(payload.date);
      fields.shoppingDate = payload.date;
    }

    if (payload.completed !== undefined) {
      fields.completed = payload.completed;
      if (payload.completed) {
        fields.completedById = user.id;
        fields.completedByName = user.name;
        fields.cancelled = false;
        fields.cancelledById = null;
        fields.cancelledByName = '';
      } else {
        fields.completedById = null;
        fields.completedByName = '';
      }
    }

    if (payload.cancelled !== undefined) {
      fields.cancelled = payload.cancelled;
      if (payload.cancelled) {
        fields.cancelledById = user.id;
        fields.cancelledByName = user.name;
        fields.completed = false;
        fields.completedById = null;
        fields.completedByName = '';
      } else {
        fields.cancelledById = null;
        fields.cancelledByName = '';
      }
    }

    const item = dailyShoppingModel.update(id, fields);
    emitDailyChanged({ action: 'updated', date: item.shoppingDate, previousDate: current.shoppingDate, item });

    const diffs = [];
    if (payload.title !== undefined && payload.title !== current.title) {
      diffs.push(`Producto: "${current.title}" → "${item.title}"`);
    }
    if (payload.quantity !== undefined && payload.quantity !== current.quantity) {
      diffs.push(`Cantidad: "${current.quantity || '—'}" → "${item.quantity || '—'}"`);
    }
    if (payload.notes !== undefined && payload.notes !== current.notes) {
      diffs.push(`Nota actualizada`);
    }
    if (payload.date !== undefined && payload.date !== current.shoppingDate) {
      diffs.push(`Fecha: ${current.shoppingDate} → ${item.shoppingDate}`);
    }

    if (payload.cancelled !== undefined && payload.cancelled !== current.cancelled) {
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.DAILY,
        action: item.cancelled ? 'daily.cancelled' : 'daily.reactivated',
        tone: item.cancelled ? 'dark' : 'teal',
        entityType: 'daily_item',
        entityId: item.id,
        title: `${item.cancelled ? 'Compra del día cancelada' : 'Compra del día reactivada'} · ${item.title}`,
        changeSummary: item.cancelled ? 'Pendiente → Cancelada' : 'Cancelada → Pendiente',
        details: `Lista del ${item.shoppingDate}${item.quantity ? ` · Cantidad: ${item.quantity}` : ''}`
      });
    } else if (payload.completed !== undefined && payload.completed !== current.completed) {
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.DAILY,
        action: item.completed ? 'daily.completed' : 'daily.reopened',
        tone: item.completed ? 'green' : 'amber',
        entityType: 'daily_item',
        entityId: item.id,
        title: `${item.completed ? 'Compra del día completada' : 'Compra del día marcada pendiente'} · ${item.title}`,
        changeSummary: item.completed ? 'Pendiente → Comprada' : 'Comprada → Pendiente',
        details: `Lista del ${item.shoppingDate}${item.quantity ? ` · Cantidad: ${item.quantity}` : ''}`
      });
    } else if (diffs.length > 0) {
      activityService.record(user, {
        category: ACTIVITY_CATEGORIES.DAILY,
        action: 'daily.updated',
        tone: 'cyan',
        entityType: 'daily_item',
        entityId: item.id,
        title: `Compra del día editada · ${item.title}`,
        changeSummary: diffs.slice(0, 2).join(' · '),
        details: `Lista del ${item.shoppingDate}${item.notes ? ` · Nota: ${item.notes}` : ''}`
      });
    }

    return item;
  },

  remove() {
    throw new AppError(
      403,
      'DAILY_DELETE_FORBIDDEN',
      'Las compras del día no se pueden eliminar; si ya no se necesitan, márcalas como canceladas.'
    );
  }
};
