import { dailyShoppingService } from '../services/dailyShoppingService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const dailyShoppingController = {
  list: asyncHandler(async (req, res) => {
    const data = dailyShoppingService.list(req.validated.query.date);
    return sendSuccess(res, data);
  }),

  create: asyncHandler(async (req, res) => {
    const item = dailyShoppingService.create(req.user, req.validated.body);
    return sendSuccess(res, { item }, { status: 201, message: 'Compra agregada al día.' });
  }),

  update: asyncHandler(async (req, res) => {
    const item = dailyShoppingService.update(req.user, Number(req.validated.params.id), req.validated.body);
    return sendSuccess(res, { item }, { message: 'Compra del día actualizada.' });
  }),

  remove: asyncHandler(async (req, res) => {
    dailyShoppingService.remove();
    return sendSuccess(res, { id: Number(req.validated.params.id) });
  })
};
