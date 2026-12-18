import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });

const emptyToUndefined = (value) => (value === '' ? undefined : value);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_PATH: z.string().default('./data/compras.db'),
  JWT_SECRET: z.string().min(24, 'JWT_SECRET debe tener al menos 24 caracteres'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:4000'),
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./uploads'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(8),
  S3_BUCKET: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_REGION: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  S3_ENDPOINT: z.preprocess(emptyToUndefined, z.string().url().optional()),
  S3_PUBLIC_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
  VAPID_SUBJECT: z.string().default('mailto:admin@compras.local'),
  VAPID_PUBLIC_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  VAPID_PRIVATE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  SEED_ADMIN_NAME: z.string().default('Administrador'),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@compras.local'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('Admin1234!'),
  SEED_PURCHASER_NAME: z.string().default('Encargado de Compras'),
  SEED_PURCHASER_EMAIL: z.string().email().default('compras@compras.local'),
  SEED_PURCHASER_PASSWORD: z.string().min(8).default('Compras1234!'),
  WEBAUTHN_RP_NAME: z.string().default('Compras'),
  WEBAUTHN_RP_ID: z.preprocess(emptyToUndefined, z.string().optional()),
  WEBAUTHN_ORIGINS: z.preprocess(emptyToUndefined, z.string().optional())
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
  throw new Error(`Configuración de entorno inválida: ${details}`);
}

const raw = parsed.data;

const resolveFromBackend = (value) => (path.isAbsolute(value) ? value : path.resolve(BACKEND_ROOT, value));

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  databasePath: raw.DATABASE_PATH === ':memory:' ? ':memory:' : resolveFromBackend(raw.DATABASE_PATH),
  uploadDir: resolveFromBackend(raw.UPLOAD_DIR),
  corsOrigins: raw.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
  webAuthnOrigins: raw.WEBAUTHN_ORIGINS
    ? raw.WEBAUTHN_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean)
    : [],
  s3ForcePathStyle: raw.S3_FORCE_PATH_STYLE === 'true'
};

const PRIVATE_LAN_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

const DEV_TUNNEL_ORIGIN_RE =
  /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(trycloudflare\.com|ngrok-free\.app|ngrok\.io|loca\.lt)$/i;

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (env.corsOrigins.includes(origin) || env.webAuthnOrigins.includes(origin)) return true;
  if (!env.isProduction && (PRIVATE_LAN_ORIGIN_RE.test(origin) || DEV_TUNNEL_ORIGIN_RE.test(origin))) {
    return true;
  }
  return false;
}
