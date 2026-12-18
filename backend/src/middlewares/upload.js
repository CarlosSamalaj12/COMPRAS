import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
    files: 6,
    fields: 20,
    fieldSize: 100_000
  },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return callback(new AppError(400, 'INVALID_FILE_TYPE', 'La fotografía debe ser una imagen (JPG, PNG, WEBP, etc.).'));
    }
    return callback(null, true);
  }
});

export const uploadRequestPhotos = upload.array('photos', 6);
