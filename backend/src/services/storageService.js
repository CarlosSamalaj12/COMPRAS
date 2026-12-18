import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../config/env.js';
import { AppError, badRequest } from '../utils/AppError.js';

let s3Client = null;

function getS3Client() {
  const missing = ['S3_BUCKET', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'].filter(
    (key) => !env[key]
  );
  if (missing.length > 0) {
    throw new AppError(
      500,
      'STORAGE_NOT_CONFIGURED',
      `Falta configurar el almacenamiento S3: ${missing.join(', ')}.`
    );
  }

  if (!s3Client) {
    s3Client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.s3ForcePathStyle,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY
      }
    });
  }
  return s3Client;
}

function s3PublicUrl(key) {
  if (env.S3_PUBLIC_BASE_URL) return `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
  if (env.S3_ENDPOINT) return `${env.S3_ENDPOINT.replace(/\/$/, '')}/${env.S3_BUCKET}/${key}`;
  return `https://${env.S3_BUCKET}.s3.${env.S3_REGION}.amazonaws.com/${key}`;
}

async function toWebp(buffer) {
  if (!buffer || buffer.length === 0) throw badRequest('La fotografía está vacía.');

  try {
    const image = sharp(buffer, { failOn: 'none', limitInputPixels: 40_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !['jpeg', 'png', 'webp', 'gif', 'tiff', 'avif', 'heif', 'svg'].includes(metadata.format)) {
      throw badRequest('El archivo debe ser una imagen válida (JPG, PNG, WEBP, etc.).');
    }

    return await image
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toBuffer();
  } catch (error) {
    if (error.isOperational) throw error;
    throw badRequest('No se pudo procesar la imagen. Intenta con otra fotografía.');
  }
}

async function saveLocal(webpBuffer, relativeKey) {
  const absolutePath = path.join(env.uploadDir, ...relativeKey.split('/'));
  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, webpBuffer);
  return `/${['uploads', ...relativeKey.split('/')].join('/')}`;
}

async function saveS3(webpBuffer, relativeKey) {
  const client = getS3Client();
  const key = `uploads/${relativeKey}`;
  await client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
      Body: webpBuffer,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable'
    })
  );
  return s3PublicUrl(key);
}

/**
 * Storage abstracto: convierte cualquier imagen a .webp y la guarda en disco o S3.
 * Para agregar otro proveedor, basta con implementar un nuevo driver aquí.
 */
export const storageService = {
  async saveImage(buffer, { folder = 'requests' } = {}) {
    const safeFolder = folder.replace(/[^a-z0-9_-]/gi, '') || 'requests';
    const webpBuffer = await toWebp(buffer);
    const filename = `${Date.now()}-${crypto.randomUUID()}.webp`;
    const relativeKey = `${safeFolder}/${filename}`;

    if (env.STORAGE_DRIVER === 's3') {
      return saveS3(webpBuffer, relativeKey);
    }
    return saveLocal(webpBuffer, relativeKey);
  },

  driver() {
    return env.STORAGE_DRIVER;
  }
};
