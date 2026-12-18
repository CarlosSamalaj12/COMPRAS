import { templateService } from '../services/templateService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const templateController = {
  list: asyncHandler(async (req, res) => {
    const items = templateService.list(req.user, {
      areaId: req.validated.query.areaId ?? null
    });
    return sendSuccess(res, { items });
  }),

  create: asyncHandler(async (req, res) => {
    const template = templateService.create(req.user, req.validated.body);
    return sendSuccess(res, { template }, { status: 201, message: 'Lista frecuente guardada.' });
  }),

  update: asyncHandler(async (req, res) => {
    const template = templateService.update(req.user, Number(req.validated.params.id), req.validated.body);
    return sendSuccess(res, { template }, { message: 'Lista frecuente actualizada.' });
  }),

  remove: asyncHandler(async (req, res) => {
    const data = templateService.remove(req.user, Number(req.validated.params.id));
    return sendSuccess(res, data, { message: 'Lista frecuente eliminada.' });
  })
};
