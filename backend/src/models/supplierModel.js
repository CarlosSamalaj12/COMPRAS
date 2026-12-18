import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toSupplier(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone || '',
    category: row.category || '',
    notes: row.notes || '',
    active: Boolean(row.active),
    createdById: row.created_by_id ?? null,
    createdByName: row.created_by_name || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const supplierModel = {
  list({ includeInactive = false } = {}) {
    const where = includeInactive ? '' : 'WHERE active = 1';
    return all(`SELECT * FROM suppliers ${where} ORDER BY active DESC, name COLLATE NOCASE ASC`).map(toSupplier);
  },

  findById(id) {
    return toSupplier(get('SELECT * FROM suppliers WHERE id = ?', [id]));
  },

  findByName(name) {
    return toSupplier(get('SELECT * FROM suppliers WHERE name = ? COLLATE NOCASE', [name]));
  },

  create({ name, phone = '', category = '', notes = '', active = true, createdById = null, createdByName = '' }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO suppliers (name, phone, category, notes, active, created_by_id, created_by_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, phone, category, notes, active ? 1 : 0, createdById, createdByName, now, now]
    );
    return this.findById(result.lastInsertRowid);
  },

  update(id, fields) {
    const current = this.findById(id);
    if (!current) return null;
    const next = { ...current, ...fields };
    run(
      `UPDATE suppliers
       SET name = ?, phone = ?, category = ?, notes = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [next.name, next.phone, next.category, next.notes, next.active ? 1 : 0, nowIso(), id]
    );
    return this.findById(id);
  },

  remove(id) {
    return run('DELETE FROM suppliers WHERE id = ?', [id]).changes > 0;
  }
};
