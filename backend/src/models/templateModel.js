import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function parseItems(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function toTemplate(row) {
  if (!row) return null;
  return {
    id: row.id,
    areaId: row.area_id,
    areaName: row.area_name,
    name: row.name,
    items: parseItems(row.items_json),
    supplierContact: row.supplier_contact || '',
    supplierDetails: row.supplier_details || '',
    notes: row.notes || '',
    createdById: row.created_by_id ?? null,
    createdByName: row.created_by_name || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const templateModel = {
  list({ areaId = null } = {}) {
    if (areaId != null) {
      return all(
        'SELECT * FROM request_templates WHERE area_id = ? ORDER BY name COLLATE NOCASE ASC, id DESC',
        [areaId]
      ).map(toTemplate);
    }
    return all('SELECT * FROM request_templates ORDER BY area_name COLLATE NOCASE ASC, name COLLATE NOCASE ASC').map(
      toTemplate
    );
  },

  findById(id) {
    return toTemplate(get('SELECT * FROM request_templates WHERE id = ?', [id]));
  },

  create({
    areaId,
    areaName,
    name,
    items,
    supplierContact = '',
    supplierDetails = '',
    notes = '',
    createdById = null,
    createdByName = ''
  }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO request_templates (
         area_id, area_name, name, items_json, supplier_contact, supplier_details, notes,
         created_by_id, created_by_name, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        areaId,
        areaName,
        name,
        JSON.stringify(items),
        supplierContact,
        supplierDetails,
        notes,
        createdById,
        createdByName,
        now,
        now
      ]
    );
    return this.findById(result.lastInsertRowid);
  },

  update(id, fields) {
    const current = this.findById(id);
    if (!current) return null;
    const next = { ...current, ...fields };
    run(
      `UPDATE request_templates
       SET name = ?, items_json = ?, supplier_contact = ?, supplier_details = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.name,
        JSON.stringify(next.items),
        next.supplierContact,
        next.supplierDetails,
        next.notes,
        nowIso(),
        id
      ]
    );
    return this.findById(id);
  },

  remove(id) {
    return run('DELETE FROM request_templates WHERE id = ?', [id]).changes > 0;
  }
};
