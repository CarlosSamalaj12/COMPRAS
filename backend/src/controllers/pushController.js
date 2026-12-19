import { pushService } from '../services/pushService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const pushController = {
  publicKey: asyncHandler(async (_req, res) => {
    return sendSuccess(res, {
      configured: pushService.isConfigured(),
      publicKey: pushService.isConfigured() ? pushService.getPublicKey() : null
    });
  }),

  subscribe: asyncHandler(async (req, res) => {
    const { subscription, userAgent } = req.validated.body;
    pushService.subscribe(req.user.id, subscription, userAgent || req.headers['user-agent'] || '');
    return sendSuccess(res, { subscribed: true }, { status: 201, message: 'Notificaciones activadas en este dispositivo.' });
  }),

  unsubscribe: asyncHandler(async (req, res) => {
    const removed = pushService.unsubscribe(req.user.id, req.validated.body.endpoint);
    return sendSuccess(res, { removed }, { message: 'Notificaciones desactivadas en este dispositivo.' });
  }),

  test: asyncHandler(async (req, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const delaySeconds = Number(req.body?.delaySeconds || 0);
    const result = await pushService.sendTest(req.user, { endpoint, delaySeconds });
    return sendSuccess(res, result, {
      message: result.scheduled
        ? `Notificación programada en ${result.delaySeconds} segundos.`
        : 'Notificación de prueba enviada.'
    });
  })
};
