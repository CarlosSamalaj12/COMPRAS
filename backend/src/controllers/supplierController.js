import { ROLES } from '../config/constants.js';
import { supplierService } from '../services/supplierService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const supplierController = {
  list: asyncHandler(async (req, res) => {
    const canSeeInactive =
      req.user.role === ROLES.ADMIN ||
      req.user.role === ROLES.AUTORIZADOR ||
      req.user.role === ROLES.COMPRAS;
    const includeInactive = canSeeInactive && req.query.includeInactive === 'true';
    const items = supplierService.list({ includeInactive });
    return sendSuccess(res, { items });
  }),

  create: asyncHandler(async (req, res) => {
    const supplier = supplierService.create(req.validated.body, req.user);
    return sendSuccess(res, { supplier }, { status: 201, message: 'Proveedor guardado.' });
  }),

  update: asyncHandler(async (req, res) => {
    const supplier = supplierService.update(Number(req.validated.params.id), req.validated.body, req.user);
    return sendSuccess(res, { supplier }, { message: 'Proveedor actualizado.' });
  }),

  remove: asyncHandler(async (req, res) => {
    const data = supplierService.remove(Number(req.validated.params.id), req.user);
    return sendSuccess(res, data, { message: 'Proveedor eliminado.' });
  })
};
