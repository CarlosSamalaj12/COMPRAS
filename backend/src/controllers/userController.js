import { userService } from '../services/userService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const userController = {
  list: asyncHandler(async (req, res) => {
    const items = userService.list(req.validated.query);
    return sendSuccess(res, { items });
  }),

  create: asyncHandler(async (req, res) => {
    const user = await userService.create(req.validated.body, req.user);
    return sendSuccess(res, { user }, { status: 201, message: 'Usuario creado.' });
  }),

  update: asyncHandler(async (req, res) => {
    const user = await userService.update(Number(req.validated.params.id), req.validated.body, req.user);
    return sendSuccess(res, { user }, { message: 'Usuario actualizado.' });
  }),

  remove: asyncHandler(async (req, res) => {
    const data = userService.remove(Number(req.validated.params.id), req.user);
    return sendSuccess(res, data, { message: 'Usuario eliminado.' });
  })
};
