import { authService } from '../services/authService.js';
import { passkeyService } from '../services/passkeyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const authController = {
  login: asyncHandler(async (req, res) => {
    const data = await authService.login(req.validated.body);
    return sendSuccess(res, data, { message: 'Sesión iniciada.' });
  }),

  me: asyncHandler(async (req, res) => {
    return sendSuccess(res, { user: authService.getMe(req.user.id) });
  }),

  listPasskeys: asyncHandler(async (req, res) => {
    const items = passkeyService.listForUser(req.user.id);
    return sendSuccess(res, { items });
  }),

  beginPasskeyRegistration: asyncHandler(async (req, res) => {
    const data = await passkeyService.beginRegistration(req.user, req);
    return sendSuccess(res, data);
  }),

  finishPasskeyRegistration: asyncHandler(async (req, res) => {
    const passkey = await passkeyService.finishRegistration(req.user, req.validated.body, req);
    return sendSuccess(res, { passkey }, { status: 201, message: 'Huella / Face ID activado en este dispositivo.' });
  }),

  beginPasskeyLogin: asyncHandler(async (req, res) => {
    const data = await passkeyService.beginAuthentication(req);
    return sendSuccess(res, data);
  }),

  finishPasskeyLogin: asyncHandler(async (req, res) => {
    const data = await passkeyService.finishAuthentication(req.validated.body);
    return sendSuccess(res, data, { message: 'Sesión iniciada con biometría.' });
  }),

  removePasskey: asyncHandler(async (req, res) => {
    const data = passkeyService.removeForUser(req.user, Number(req.validated.params.id));
    return sendSuccess(res, data, { message: 'Acceso biométrico eliminado.' });
  })
};
