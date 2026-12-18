import { dispatchDailyReminder } from '../services/reminderScheduler.js';
import { requestService } from '../services/requestService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/http.js';

export const requestController = {
  assignees: asyncHandler(async (req, res) => {
    const items = requestService.listAssignees(req.validated.query.areaId ?? null);
    return sendSuccess(res, { items });
  }),

  approvers: asyncHandler(async (_req, res) => {
    const items = requestService.listApprovers();
    return sendSuccess(res, { items });
  }),

  todaySummary: asyncHandler(async (req, res) => {
    const data = requestService.todaySummary(req.user);
    return sendSuccess(res, data);
  }),

  getReminderConfig: asyncHandler(async (_req, res) => {
    const config = requestService.getReminderConfig();
    return sendSuccess(res, { config });
  }),

  updateReminderConfig: asyncHandler(async (req, res) => {
    const config = requestService.updateReminderConfig(req.user, req.validated.body);
    return sendSuccess(res, { config }, { message: 'Alerta diaria actualizada.' });
  }),

  testReminder: asyncHandler(async (req, res) => {
    const outcome = await dispatchDailyReminder({ force: true, actor: req.user });
    return sendSuccess(res, outcome, {
      message: outcome.sent
        ? 'Recordatorio de prueba enviado a tu dispositivo.'
        : 'No tienes compras atrasadas ni pendientes para hoy.'
    });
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

  updateSupplier: asyncHandler(async (req, res) => {
    const result = requestService.updateSupplier(req.user, Number(req.validated.params.id), req.validated.body);
    return sendSuccess(res, result, {
      message: result.autoMovedToQuote
        ? 'Proveedor guardado y estado avanzado automáticamente a “En cotización”.'
        : 'Datos de proveedor y notas actualizados.'
    });
  }),

  requestApproval: asyncHandler(async (req, res) => {
    const request = requestService.requestApproval(
      req.user,
      Number(req.validated.params.id),
      req.validated.body
    );
    return sendSuccess(res, { request }, { message: 'Solicitud de autorización enviada.' });
  }),

  cancelApproval: asyncHandler(async (req, res) => {
    const request = requestService.cancelApprovalRequest(req.user, Number(req.validated.params.id));
    return sendSuccess(res, { request }, { message: 'Solicitud de autorización cancelada.' });
  }),

  decideApproval: asyncHandler(async (req, res) => {
    const result = requestService.decideApproval(
      req.user,
      Number(req.validated.params.id),
      req.validated.body
    );
    return sendSuccess(res, result, {
      message:
        req.validated.body.decision === 'approved'
          ? 'Compra autorizada correctamente.'
          : 'Solicitud marcada como No Autorizado.'
    });
  }),

  confirmReceipt: asyncHandler(async (req, res) => {
    const request = requestService.confirmReceipt(
      req.user,
      Number(req.validated.params.id),
      req.validated.body
    );
    return sendSuccess(res, { request }, {
      message:
        req.validated.body.status === 'confirmed'
          ? 'Recepción confirmada correctamente.'
          : req.validated.body.status === 'issue'
            ? 'Reporte de faltante o daño enviado a Compras.'
            : 'Incidencia marcada como resuelta.'
    });
  }),

  nudge: asyncHandler(async (req, res) => {
    const request = requestService.nudgeRequest(
      req.user,
      Number(req.validated.params.id),
      req.validated.body
    );
    return sendSuccess(res, { request }, {
      message: 'Recordatorio de seguimiento enviado a Compras.'
    });
  }),

  history: asyncHandler(async (req, res) => {
    const items = requestService.listHistory(req.user, Number(req.validated.params.id));
    return sendSuccess(res, { items });
  })
};
