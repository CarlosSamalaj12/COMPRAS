import { fileURLToPath } from 'node:url';
import { ROLES } from '../config/constants.js';
import { env } from '../config/env.js';
import { areaModel } from '../models/areaModel.js';
import { userModel } from '../models/userModel.js';
import { passwordService } from '../services/authService.js';

const BASE_AREAS = [
  { name: 'Restaurante', description: 'Área operativa de restaurante', isPurchasing: false },
  { name: 'Cocina', description: 'Área operativa de cocina', isPurchasing: false },
  { name: 'Camarerías', description: 'Área operativa de camarerías', isPurchasing: false },
  { name: 'Compras', description: 'Área centralizada que recibe y gestiona los pedidos', isPurchasing: true }
];

async function ensureUser({ name, email, password, role, areaId }) {
  const existing = userModel.findByEmail(email);
  if (existing) return { user: existing, created: false };

  const passwordHash = await passwordService.hash(password);
  const user = userModel.create({ name, email: email.toLowerCase(), passwordHash, role, areaId, active: true });
  return { user, created: true };
}

/**
 * Semilla idempotente: no duplica registros ni sobrescribe cambios hechos por el admin.
 */
export async function seedDatabase({ quiet = false } = {}) {
  const log = (...args) => {
    if (!quiet) console.log(...args);
  };

  for (const area of BASE_AREAS) {
    if (!areaModel.findByName(area.name)) {
      areaModel.create({ ...area, active: true });
      log(`[seed] Área creada: ${area.name}`);
    }
  }

  const comprasArea = areaModel.findByName('Compras');
  let createdThisRun = 0;

  const admin = await ensureUser({
    name: env.SEED_ADMIN_NAME,
    email: env.SEED_ADMIN_EMAIL,
    password: env.SEED_ADMIN_PASSWORD,
    role: ROLES.ADMIN,
    areaId: comprasArea?.id ?? null
  });
  if (admin.created) {
    createdThisRun += 1;
    log(`[seed] Administrador creado: ${admin.user.email}`);
  }

  const purchaser = await ensureUser({
    name: env.SEED_PURCHASER_NAME,
    email: env.SEED_PURCHASER_EMAIL,
    password: env.SEED_PURCHASER_PASSWORD,
    role: ROLES.COMPRAS,
    areaId: comprasArea?.id ?? null
  });
  if (purchaser.created) {
    createdThisRun += 1;
    log(`[seed] Encargado de compras creado: ${purchaser.user.email}`);
  }

  log(
    createdThisRun > 0
      ? `[seed] Listo. Se crearon ${createdThisRun} usuarios y las áreas base ya existen.`
      : '[seed] Sin cambios: los datos iniciales ya existen.'
  );

  return {
    adminEmail: env.SEED_ADMIN_EMAIL,
    purchaserEmail: env.SEED_PURCHASER_EMAIL
  };
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('[seed] Error:', error);
      process.exit(1);
    });
}
