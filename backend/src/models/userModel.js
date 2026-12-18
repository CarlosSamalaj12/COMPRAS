import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

const SELECT_BASE = `
  SELECT u.*, a.name AS area_name, a.is_purchasing AS area_is_purchasing
  FROM users u
  LEFT JOIN areas a ON a.id = u.area_id
`;

function toUser(row, { includePassword = false } = {}) {
  if (!row) return null;
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    areaId: row.area_id ?? null,
    areaName: row.area_name ?? null,
    areaIsPurchasing: row.area_is_purchasing == null ? false : Boolean(row.area_is_purchasing),
    active: Boolean(row.active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
  if (includePassword) user.passwordHash = row.password_hash;
  return user;
}

function buildListQuery({ role, areaId, active, search, purchasingOnly } = {}) {
  const where = [];
  const params = [];

  if (role) {
    where.push('u.role = ?');
    params.push(role);
  }
  if (areaId != null) {
    where.push('u.area_id = ?');
    params.push(areaId);
  }
  if (active != null) {
    where.push('u.active = ?');
    params.push(active ? 1 : 0);
  }
  if (search) {
    where.push('(u.name LIKE ? OR u.email LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like);
  }
  if (purchasingOnly) {
    where.push("a.is_purchasing = 1 AND a.active = 1 AND u.role IN ('compras', 'admin', 'autorizador')");
  }

  return { clause: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

export const userModel = {
  list(filters = {}) {
    const { clause, params } = buildListQuery(filters);
    return all(`${SELECT_BASE} ${clause} ORDER BY u.active DESC, u.name COLLATE NOCASE ASC`, params).map((row) =>
      toUser(row)
    );
  },

  listAssignees(areaId = null) {
    const filters = { active: true, purchasingOnly: true };
    if (areaId != null) filters.areaId = areaId;
    return this.list(filters);
  },

  listPurchasingStaffIds() {
    return all("SELECT id FROM users WHERE active = 1 AND role IN ('compras', 'admin', 'autorizador')").map(
      (row) => Number(row.id)
    );
  },

  listComprasIds() {
    return all("SELECT id FROM users WHERE active = 1 AND role = 'compras'").map((row) => Number(row.id));
  },

  listApprovers({ includeAdminsFallback = false } = {}) {
    const dedicated = all(
      `${SELECT_BASE} WHERE u.active = 1 AND u.role = 'autorizador' ORDER BY u.name COLLATE NOCASE ASC`
    ).map((row) => toUser(row));
    if (dedicated.length > 0 || !includeAdminsFallback) return dedicated;
    return all(
      `${SELECT_BASE} WHERE u.active = 1 AND u.role = 'admin' ORDER BY u.name COLLATE NOCASE ASC`
    ).map((row) => toUser(row));
  },

  listApproverIds({ includeAdminsFallback = true } = {}) {
    const dedicated = all("SELECT id FROM users WHERE active = 1 AND role = 'autorizador'").map((row) =>
      Number(row.id)
    );
    if (dedicated.length > 0 || !includeAdminsFallback) return dedicated;
    return all("SELECT id FROM users WHERE active = 1 AND role = 'admin'").map((row) => Number(row.id));
  },

  findById(id) {
    return toUser(get(`${SELECT_BASE} WHERE u.id = ?`, [id]));
  },

  findAuthById(id) {
    return toUser(get(`${SELECT_BASE} WHERE u.id = ?`, [id]), { includePassword: true });
  },

  findByEmailWithPassword(email) {
    return toUser(get(`${SELECT_BASE} WHERE u.email = ? COLLATE NOCASE`, [email]), { includePassword: true });
  },

  findByEmail(email) {
    return toUser(get(`${SELECT_BASE} WHERE u.email = ? COLLATE NOCASE`, [email]));
  },

  countActiveAdmins() {
    return Number(
      get("SELECT COUNT(*) AS total FROM users WHERE role IN ('admin', 'autorizador') AND active = 1").total
    );
  },

  create({ name, email, passwordHash, role, areaId, active = true }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO users (name, email, password_hash, role, area_id, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, email, passwordHash, role, areaId ?? null, active ? 1 : 0, now, now]
    );
    return this.findById(result.lastInsertRowid);
  },

  update(id, fields) {
    const current = this.findAuthById(id);
    if (!current) return null;

    const next = { ...current, ...fields };
    run(
      `UPDATE users
       SET name = ?, email = ?, password_hash = ?, role = ?, area_id = ?, active = ?, updated_at = ?
       WHERE id = ?`,
      [
        next.name,
        next.email,
        next.passwordHash,
        next.role,
        next.areaId ?? null,
        next.active ? 1 : 0,
        nowIso(),
        id
      ]
    );
    return this.findById(id);
  },

  remove(id) {
    return run('DELETE FROM users WHERE id = ?', [id]).changes > 0;
  }
};
