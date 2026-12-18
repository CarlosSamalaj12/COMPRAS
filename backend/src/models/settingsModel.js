import { get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

export const settingsModel = {
  getJson(key, fallback) {
    const row = get('SELECT * FROM app_settings WHERE key = ?', [key]);
    if (!row) {
      return {
        value: fallback,
        updatedById: null,
        updatedByName: '',
        updatedAt: null
      };
    }

    try {
      return {
        value: JSON.parse(row.value),
        updatedById: row.updated_by_id ?? null,
        updatedByName: row.updated_by_name || '',
        updatedAt: row.updated_at || null
      };
    } catch {
      return {
        value: fallback,
        updatedById: row.updated_by_id ?? null,
        updatedByName: row.updated_by_name || '',
        updatedAt: row.updated_at || null
      };
    }
  },

  setJson(key, value, { updatedById = null, updatedByName = '' } = {}) {
    const now = nowIso();
    const serialized = JSON.stringify(value);
    run(
      `INSERT INTO app_settings (key, value, updated_by_id, updated_by_name, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_by_id = excluded.updated_by_id,
         updated_by_name = excluded.updated_by_name,
         updated_at = excluded.updated_at`,
      [key, serialized, updatedById, updatedByName, now]
    );
    return this.getJson(key, value);
  }
};
