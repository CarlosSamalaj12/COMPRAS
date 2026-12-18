import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

function zodDetails(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'general',
    message: issue.message
  }));
}

function sqliteMessage(error) {
  if (error.message?.includes('UNIQUE')) return 'Ya existe un registro con esos datos.';
  if (error.message?.includes('FOREIGN KEY')) return 'La operación está bloqueada por registros relacionados.';
  if (error.message?.includes('CHECK')) return 'Los datos no cumplen una regla de validación.';
  return 'No se pudo guardar la información.';
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return;

  if (error instanceof ZodError) {
    return res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los datos enviados.',
        details: zodDetails(error)
      }
    });
  }

  if (error instanceof multer.MulterError) {
    const isTooLarge = error.code === 'LIMIT_FILE_SIZE';
    const isTooMany = error.code === 'LIMIT_FILE_COUNT';
    return res.status(isTooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: isTooLarge ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR',
        message: isTooLarge
          ? `Cada fotografía debe pesar menos de ${env.MAX_UPLOAD_MB} MB.`
          : isTooMany
            ? 'Puedes subir como máximo 6 fotografías por solicitud.'
            : 'No se pudieron recibir las fotografías. Envía las imágenes en el campo "photos".'
      }
    });
  }

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {})
      }
    });
  }

  if (typeof error?.code === 'string' && error.code.startsWith('SQLITE_CONSTRAINT')) {
    return res.status(409).json({
      success: false,
      error: { code: 'CONFLICT', message: sqliteMessage(error) }
    });
  }

  if (error?.status === 404) {
    return res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Recurso no encontrado.' }
    });
  }

  if (!env.isProduction) console.error('[error]', error);

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error inesperado en el servidor.'
    }
  });
}
