import { userModel } from '../models/userModel.js';
import { unauthorized } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/tokens.js';

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(unauthorized('Falta el token de acceso.'));
  }

  try {
    const payload = verifyAccessToken(token);
    const user = userModel.findById(Number(payload.sub));
    if (!user || !user.active) {
      return next(unauthorized('La sesión ya no es válida.'));
    }
    req.user = user;
    return next();
  } catch {
    return next(unauthorized('El token es inválido o expiró.'));
  }
}
