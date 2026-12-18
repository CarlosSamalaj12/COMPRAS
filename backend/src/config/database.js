import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from './env.js';

if (env.databasePath !== ':memory:') {
  fs.mkdirSync(path.dirname(env.databasePath), { recursive: true });
}

export const db = new DatabaseSync(env.databasePath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT NOT NULL DEFAULT '',
    is_purchasing INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'autorizador', 'compras', 'solicitante')),
    area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
    area_name TEXT NOT NULL,
    requester_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    requester_name TEXT NOT NULL,
    assigned_to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    assigned_to_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    description TEXT NOT NULL,
    photo_url TEXT NOT NULL,
    request_date TEXT NOT NULL,
    supplier_contact TEXT NOT NULL DEFAULT '',
    supplier_details TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS request_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    description TEXT NOT NULL,
    delivered INTEGER NOT NULL DEFAULT 0,
    delivered_at TEXT,
    delivered_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    delivered_by_name TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS request_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    url TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS request_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
    from_status TEXT,
    to_status TEXT NOT NULL,
    changed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    changed_by_name TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_passkeys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    credential_id TEXT NOT NULL UNIQUE,
    public_key TEXT NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]',
    device_type TEXT NOT NULL DEFAULT 'singleDevice',
    backed_up INTEGER NOT NULL DEFAULT 0,
    device_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_used_at TEXT
  );

  CREATE TABLE IF NOT EXISTS daily_shopping_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    quantity TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    shopping_date TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    completed_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    completed_by_name TEXT NOT NULL DEFAULT '',
    created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by_name TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    action TEXT NOT NULL,
    tone TEXT NOT NULL DEFAULT 'neutral',
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    title TEXT NOT NULL,
    change_summary TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    metadata TEXT NOT NULL DEFAULT '{}',
    actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    phone TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS request_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    area_id INTEGER NOT NULL REFERENCES areas(id) ON DELETE CASCADE,
    area_name TEXT NOT NULL,
    name TEXT NOT NULL,
    items_json TEXT NOT NULL,
    supplier_contact TEXT NOT NULL DEFAULT '',
    supplier_details TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_by_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
  CREATE INDEX IF NOT EXISTS idx_requests_area ON requests(area_id);
  CREATE INDEX IF NOT EXISTS idx_requests_date ON requests(request_date);
  CREATE INDEX IF NOT EXISTS idx_requests_assigned ON requests(assigned_to_id);
  CREATE INDEX IF NOT EXISTS idx_history_request ON request_status_history(request_id);
  CREATE INDEX IF NOT EXISTS idx_items_request ON request_items(request_id);
  CREATE INDEX IF NOT EXISTS idx_photos_request ON request_photos(request_id);
  CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
  CREATE INDEX IF NOT EXISTS idx_passkeys_user ON user_passkeys(user_id);
  CREATE INDEX IF NOT EXISTS idx_daily_date ON daily_shopping_items(shopping_date);
  CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_category ON activity_logs(category);
  CREATE INDEX IF NOT EXISTS idx_activity_actor ON activity_logs(actor_id);
  CREATE INDEX IF NOT EXISTS idx_suppliers_active ON suppliers(active);
  CREATE INDEX IF NOT EXISTS idx_templates_area ON request_templates(area_id);
`);

// Migración segura para permitir rol 'autorizador' en bases de datos existentes.
const usersTableDef = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
if (usersTableDef?.sql && !usersTableDef.sql.includes("'autorizador'")) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin', 'autorizador', 'compras', 'solicitante')),
        area_id INTEGER REFERENCES areas(id) ON DELETE SET NULL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO users_new (id, name, email, password_hash, role, area_id, active, created_at, updated_at)
      SELECT id, name, email, password_hash, role, area_id, active, created_at, updated_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.exec('COMMIT;');
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

// Migraciones ligeras para bases locales existentes.
const requestColumns = new Set(
  db.prepare('PRAGMA table_info(requests)').all().map((column) => column.name)
);
const requestApprovalMigrations = [
  ['approval_status', "TEXT NOT NULL DEFAULT 'none'"],
  ['approval_requested_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['approval_requested_by_name', "TEXT NOT NULL DEFAULT ''"],
  ['approval_requested_at', 'TEXT'],
  ['approval_target_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['approval_target_name', "TEXT NOT NULL DEFAULT ''"],
  ['approval_request_note', "TEXT NOT NULL DEFAULT ''"],
  ['approval_decided_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['approval_decided_by_name', "TEXT NOT NULL DEFAULT ''"],
  ['approval_decided_at', 'TEXT'],
  ['approval_decision_note', "TEXT NOT NULL DEFAULT ''"],
  ['receipt_status', "TEXT NOT NULL DEFAULT 'none'"],
  ['receipt_confirmed_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['receipt_confirmed_by_name', "TEXT NOT NULL DEFAULT ''"],
  ['receipt_confirmed_at', 'TEXT'],
  ['receipt_note', "TEXT NOT NULL DEFAULT ''"],
  ['nudge_count', 'INTEGER NOT NULL DEFAULT 0'],
  ['last_nudge_at', 'TEXT'],
  ['last_nudge_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['last_nudge_by_name', "TEXT NOT NULL DEFAULT ''"],
  ['last_nudge_note', "TEXT NOT NULL DEFAULT ''"]
];
for (const [column, definition] of requestApprovalMigrations) {
  if (!requestColumns.has(column)) {
    db.exec(`ALTER TABLE requests ADD COLUMN ${column} ${definition};`);
  }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_requests_approval ON requests(approval_status);');
db.exec('CREATE INDEX IF NOT EXISTS idx_requests_receipt ON requests(receipt_status);');

const dailyColumns = new Set(
  db.prepare('PRAGMA table_info(daily_shopping_items)').all().map((column) => column.name)
);
const dailyMigrations = [
  ['cancelled', 'INTEGER NOT NULL DEFAULT 0'],
  ['cancelled_at', 'TEXT'],
  ['cancelled_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['cancelled_by_name', "TEXT NOT NULL DEFAULT ''"]
];
for (const [column, definition] of dailyMigrations) {
  if (!dailyColumns.has(column)) {
    db.exec(`ALTER TABLE daily_shopping_items ADD COLUMN ${column} ${definition};`);
  }
}

const requestItemColumns = new Set(
  db.prepare('PRAGMA table_info(request_items)').all().map((column) => column.name)
);
const requestItemMigrations = [
  ['delivered', 'INTEGER NOT NULL DEFAULT 0'],
  ['delivered_at', 'TEXT'],
  ['delivered_by_id', 'INTEGER REFERENCES users(id) ON DELETE SET NULL'],
  ['delivered_by_name', "TEXT NOT NULL DEFAULT ''"]
];
for (const [column, definition] of requestItemMigrations) {
  if (!requestItemColumns.has(column)) {
    db.exec(`ALTER TABLE request_items ADD COLUMN ${column} ${definition};`);
  }
}

// Garantiza que toda solicitud tenga filas reales en request_items para marcar entregas parciales.
db.exec(`
  INSERT INTO request_items (request_id, position, quantity, description, delivered, delivered_at)
  SELECT r.id, 0, r.quantity, r.description,
         CASE WHEN r.status = 'Entregado a Depto.' THEN 1 ELSE 0 END,
         CASE WHEN r.status = 'Entregado a Depto.' THEN r.updated_at ELSE NULL END
  FROM requests r
  WHERE NOT EXISTS (SELECT 1 FROM request_items ri WHERE ri.request_id = r.id);
`);

// Backfill inicial único de bitácora si ya existían movimientos previos en request_status_history.
const activityCount = Number(db.prepare('SELECT COUNT(*) AS total FROM activity_logs').get().total);
if (activityCount === 0) {
  db.exec(`
    INSERT INTO activity_logs (
      category, action, tone, entity_type, entity_id, title, change_summary, details, metadata,
      actor_id, actor_name, actor_role, created_at
    )
    SELECT
      CASE WHEN h.from_status IS NULL THEN 'requests' ELSE 'status' END,
      CASE WHEN h.from_status IS NULL THEN 'request.created' ELSE 'request.status_changed' END,
      CASE
        WHEN h.from_status IS NULL THEN 'green'
        WHEN h.to_status = 'Entregado a Depto.' THEN 'green'
        WHEN h.to_status = 'Entrega parcial' THEN 'amber'
        WHEN h.to_status = 'Se Cancelo el pedido' THEN 'dark'
        WHEN h.to_status = 'No Autorizado' THEN 'red'
        ELSE 'violet'
      END,
      'request',
      h.request_id,
      CASE
        WHEN h.from_status IS NULL THEN 'Nueva solicitud · #' || h.request_id
        ELSE 'Cambio de estado · Solicitud #' || h.request_id
      END,
      CASE
        WHEN h.from_status IS NULL THEN 'Creada → ' || h.to_status
        ELSE h.from_status || ' → ' || h.to_status
      END,
      CASE
        WHEN h.note <> '' THEN h.note
        ELSE COALESCE((SELECT r.area_name || ' · ' || r.description FROM requests r WHERE r.id = h.request_id), '')
      END,
      '{}',
      h.changed_by_id,
      h.changed_by_name,
      '',
      h.created_at
    FROM request_status_history h
    ORDER BY h.created_at ASC, h.id ASC;
  `);
}

export function run(sql, params = []) {
  const result = db.prepare(sql).run(...params);
  return { changes: Number(result.changes), lastInsertRowid: Number(result.lastInsertRowid) };
}

export function get(sql, params = []) {
  return db.prepare(sql).get(...params);
}

export function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

export function transaction(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function closeDatabase() {
  try {
    db.close();
  } catch {
    // La base ya estaba cerrada.
  }
}
