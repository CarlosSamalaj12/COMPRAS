import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

// En producción se limita a 30 intentos por IP cada 15 minutos.
// En desarrollo/test se amplía para no bloquear pruebas automatizadas.
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProduction ? 30 : 500,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_ATTEMPTS',
      message: 'Demasiados intentos de inicio de sesión. Espera unos minutos e intenta de nuevo.'
    }
  }
});
