import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toArea(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isPurchasing: Boolean(row.is_purchasing),
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const areaModel = {
  list({ includeInactive = false } = {}) {
    const sql = includeInactive
      ? 'SELECT * FROM areas ORDER BY is_purchasing DESC, name COLLATE NOCASE ASC'
      : 'SELECT * FROM areas WHERE active = 1 ORDER BY is_purchasing DESC, name COLLATE NOCASE ASC';
    return all(sql).map(toArea);
  },

  findById(id) {
    return toArea(get('SELECT * FROM areas WHERE id = ?', [id]));
  },

  findByName(name) {
    return toArea(get('SELECT * FROM areas WHERE name = ? COLLATE NOCASE', [name]));
  },

  findDefaultPurchasing() {
    return toArea(get('SELECT * FROM areas WHERE is_purchasing = 1 AND active = 1 ORDER BY id ASC LIMIT 1'));
  },

  create({ name, description = '', isPurchasing = false, active = true }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO areas (name, description, is_purchasing, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, description, isPurchasing ? 1 : 0, active ? 1 : 0, now, now]
    );
    return this.findById(result.lastInsertRowid);
  },

  update(id, fields) {
    const current = this.findById(id);
    if (!current) return null;

    const next = { ...current, ...fields };
    run(
      `UPDATE areas
       SET name = ?, description = ?, is_purchasing = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.name,
        next.description ?? '',
        next.isPurchasing ? 1 : 0,
        next.active ? 1 : 0,
        nowIso(),
        id
      ]
    );
    return this.findById(id);
  },

  remove(id) {
    return run('DELETE FROM areas WHERE id = ?', [id]).changes > 0;
  }
};
