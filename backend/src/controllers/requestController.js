import { requestService } from '../services/requestService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const requestController = {
  assignees: asyncHandler(async (req, res) => {
    const items = requestService.listAssignees(req.validated.query.areaId ?? null);
    return sendSuccess(res, { items });
  }),

  getArchiveConfig: asyncHandler(async (_req, res) => {
    const config = requestService.getArchiveConfig();
    return sendSuccess(res, { config });
  }),

  updateArchiveConfig: asyncHandler(async (req, res) => {
    const config = requestService.updateArchiveConfig(req.user, req.validated.body);
    return sendSuccess(res, { config }, { message: 'Reglas de auto-archivo actualizadas.' });
  }),

  list: asyncHandler(async (req, res) => {
    const data = requestService.list(req.user, req.validated.query);
    return sendSuccess(res, data);
  }),

  getById: asyncHandler(async (req, res) => {
    const request = requestService.getById(req.user, Number(req.validated.params.id));
    return sendSuccess(res, { request });
  }),

  create: asyncHandler(async (req, res) => {
    const request = await requestService.create(req.user, req.validated.body, req.files ?? []);
    return sendSuccess(res, { request }, { status: 201, message: 'Solicitud enviada a Compras.' });
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const request = requestService.updateStatus(req.user, Number(req.validated.params.id), req.validated.body);
    return sendSuccess(res, { request }, { message: `Estado actualizado a "${request.status}".` });
  }),

  updateDelivery: asyncHandler(async (req, res) => {
    const request = requestService.updateDelivery(req.user, Number(req.validated.params.id), req.validated.body);
    return sendSuccess(res, { request }, { message: 'Productos entregados actualizados.' });
  }),

  history: asyncHandler(async (req, res) => {
    const items = requestService.listHistory(req.user, Number(req.validated.params.id));
    return sendSuccess(res, { items });
  })
};
