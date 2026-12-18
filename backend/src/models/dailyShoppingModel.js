import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    quantity: row.quantity,
    notes: row.notes,
    shoppingDate: row.shopping_date,
    completed: Boolean(row.completed),
    completedAt: row.completed_at,
    completedById: row.completed_by_id ?? null,
    completedByName: row.completed_by_name,
    cancelled: Boolean(row.cancelled),
    cancelledAt: row.cancelled_at,
    cancelledById: row.cancelled_by_id ?? null,
    cancelledByName: row.cancelled_by_name || '',
    createdById: row.created_by_id ?? null,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const dailyShoppingModel = {
  listByDate(date) {
    return all(
      `SELECT * FROM daily_shopping_items
       WHERE shopping_date = ?
       ORDER BY completed ASC, created_at ASC, id ASC`,
      [date]
    ).map(toItem);
  },

  listUpcoming(afterDate, limit = 20) {
    return all(
      `SELECT * FROM daily_shopping_items
       WHERE shopping_date > ? AND completed = 0 AND cancelled = 0
       ORDER BY shopping_date ASC, created_at ASC, id ASC
       LIMIT ?`,
      [afterDate, limit]
    ).map(toItem);
  },

  findById(id) {
    return toItem(get('SELECT * FROM daily_shopping_items WHERE id = ?', [id]));
  },

  create({ title, quantity = '', notes = '', shoppingDate, createdById, createdByName }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO daily_shopping_items
         (title, quantity, notes, shopping_date, completed, created_by_id, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      [title, quantity, notes, shoppingDate, createdById ?? null, createdByName, now, now]
    );
    return this.findById(result.lastInsertRowid);
  },

  update(id, fields) {
    const current = this.findById(id);
    if (!current) return null;
    const next = { ...current, ...fields };

    let completedAt = current.completedAt;
    if (next.completed && !current.completed) completedAt = nowIso();
    if (!next.completed) completedAt = null;

    let cancelledAt = current.cancelledAt;
    if (next.cancelled && !current.cancelled) cancelledAt = nowIso();
    if (!next.cancelled) cancelledAt = null;

    run(
      `UPDATE daily_shopping_items
       SET title = ?, quantity = ?, notes = ?, shopping_date = ?, completed = ?, completed_at = ?,
           completed_by_id = ?, completed_by_name = ?, cancelled = ?, cancelled_at = ?,
           cancelled_by_id = ?, cancelled_by_name = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.title,
        next.quantity ?? '',
        next.notes ?? '',
        next.shoppingDate,
        next.completed ? 1 : 0,
        completedAt,
        next.completedById ?? null,
        next.completedByName ?? '',
        next.cancelled ? 1 : 0,
        cancelledAt,
        next.cancelledById ?? null,
        next.cancelledByName ?? '',
        nowIso(),
        id
      ]
    );
    return this.findById(id);
  },

  remove(id) {
    return run('DELETE FROM daily_shopping_items WHERE id = ?', [id]).changes > 0;
  }
};
