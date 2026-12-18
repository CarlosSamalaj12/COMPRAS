import { ROLES } from '../config/constants.js';
import { areaService } from '../services/areaService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const areaController = {
  list: asyncHandler(async (req, res) => {
    const includeInactive =
      (req.user.role === ROLES.ADMIN || req.user.role === ROLES.AUTORIZADOR) &&
      req.query.includeInactive === 'true';
    return sendSuccess(res, { items: areaService.list({ includeInactive }) });
  }),

  create: asyncHandler(async (req, res) => {
    const area = areaService.create(req.validated.body, req.user);
    return sendSuccess(res, { area }, { status: 201, message: 'Área creada.' });
  }),

  update: asyncHandler(async (req, res) => {
    const area = areaService.update(Number(req.validated.params.id), req.validated.body, req.user);
    return sendSuccess(res, { area }, { message: 'Área actualizada.' });
  }),

  remove: asyncHandler(async (req, res) => {
    const data = areaService.remove(Number(req.validated.params.id), req.user);
    return sendSuccess(res, data, { message: 'Área eliminada.' });
  })
};
