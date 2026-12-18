import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toActivity(row) {
  if (!row) return null;
  let metadata = {};
  try {
    metadata = row.metadata ? JSON.parse(row.metadata) : {};
  } catch {
    metadata = {};
  }
  return {
    id: row.id,
    category: row.category,
    action: row.action,
    tone: row.tone,
    entityType: row.entity_type,
    entityId: row.entity_id ?? null,
    title: row.title,
    changeSummary: row.change_summary || '',
    details: row.details || '',
    metadata,
    actorId: row.actor_id ?? null,
    actorName: row.actor_name,
    actorRole: row.actor_role || '',
    createdAt: row.created_at
  };
}

function buildWhere(filters = {}) {
  const where = [];
  const params = [];

  if (filters.category) {
    where.push('category = ?');
    params.push(filters.category);
  }
  if (filters.from) {
    where.push('substr(created_at, 1, 10) >= ?');
    params.push(filters.from);
  }
  if (filters.to) {
    where.push('substr(created_at, 1, 10) <= ?');
    params.push(filters.to);
  }
  if (filters.search) {
    where.push(
      '(title LIKE ? OR change_summary LIKE ? OR details LIKE ? OR actor_name LIKE ? OR CAST(entity_id AS TEXT) LIKE ?)'
    );
    const like = `%${filters.search}%`;
    params.push(like, like, like, like, like);
  }

  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

export const activityLogModel = {
  create(entry) {
    const now = entry.createdAt ?? nowIso();
    const result = run(
      `INSERT INTO activity_logs (
         category, action, tone, entity_type, entity_id,
         title, change_summary, details, metadata,
         actor_id, actor_name, actor_role, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.category,
        entry.action,
        entry.tone ?? 'neutral',
        entry.entityType,
        entry.entityId ?? null,
        entry.title,
        entry.changeSummary ?? '',
        entry.details ?? '',
        JSON.stringify(entry.metadata ?? {}),
        entry.actorId ?? null,
        entry.actorName || 'Sistema',
        entry.actorRole || '',
        now
      ]
    );
    return toActivity(get('SELECT * FROM activity_logs WHERE id = ?', [result.lastInsertRowid]));
  },

  list({ page = 1, limit = 30, ...filters } = {}) {
    const { clause, params } = buildWhere(filters);
    const total = Number(get(`SELECT COUNT(*) AS total FROM activity_logs ${clause}`, params).total);
    const offset = (page - 1) * limit;
    const items = all(
      `SELECT * FROM activity_logs ${clause} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    ).map(toActivity);
    return { items, total };
  },

  countsByCategory(filters = {}) {
    const { category: _ignored, ...baseFilters } = filters;
    const { clause, params } = buildWhere(baseFilters);
    const rows = all(
      `SELECT category, COUNT(*) AS total FROM activity_logs ${clause} GROUP BY category`,
      params
    );
    return Object.fromEntries(rows.map((row) => [row.category, Number(row.total)]));
  }
};
