import { forbidden } from '../utils/AppError.js';

export const authorize = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) return next(forbidden());
  if (!allowedRoles.includes(req.user.role)) {
    return next(forbidden('Tu rol no tiene permiso para esta acción.'));
  }
  return next();
};
