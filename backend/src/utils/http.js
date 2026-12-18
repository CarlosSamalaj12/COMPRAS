export function sendSuccess(res, data, { status = 200, message = undefined } = {}) {
  const payload = { success: true, data };
  if (message) payload.message = message;
  return res.status(status).json(payload);
}
