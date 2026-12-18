function resolveApiOrigin() {
  const raw = (import.meta.env.VITE_API_URL || 'http://localhost:4000').trim().replace(/\/+$/, '');
  if (typeof window !== 'undefined') {
    const currentHost = window.location.hostname;
    const isLanOrRemote = currentHost && currentHost !== 'localhost' && currentHost !== '127.0.0.1';
    if (isLanOrRemote) {
      try {
        const parsed = new URL(raw);
        const rawIsLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
        if (rawIsLocal) {
          // En túnel HTTPS (ej. trycloudflare / ngrok) usar mismo origen vía proxy de Vite.
          if (window.location.protocol === 'https:') {
            return '';
          }
          parsed.hostname = currentHost;
          return parsed.origin;
        }
      } catch {
        // Mantener valor configurado.
      }
    }
  }
  return raw;
}

export const API_ORIGIN = resolveApiOrigin();
export const TOKEN_STORAGE_KEY = 'compras_token';
export const USER_STORAGE_KEY = 'compras_user';

let accessToken = null;
let unauthorizedHandler = null;

try {
  accessToken = localStorage.getItem(TOKEN_STORAGE_KEY);
} catch {
  accessToken = null;
}

export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token || null;
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // localStorage puede no estar disponible en modo privado.
  }
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function buildQuery(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : '';
}

function defaultMessage(status) {
  if (status === 400) return 'La solicitud contiene datos inválidos.';
  if (status === 401) return 'Tu sesión expiró. Inicia sesión de nuevo.';
  if (status === 403) return 'No tienes permisos para realizar esta acción.';
  if (status === 404) return 'No se encontró el recurso solicitado.';
  if (status === 409) return 'Hay un conflicto con los datos actuales.';
  if (status === 413) return 'El archivo es demasiado grande.';
  if (status === 422) return 'Revisa los datos del formulario.';
  if (status === 429) return 'Demasiados intentos. Espera un momento.';
  if (status >= 500) return 'El servidor tuvo un problema. Intenta de nuevo.';
  return 'No se pudo completar la solicitud.';
}

async function parseResponse(response) {
  if (response.status === 204) return null;
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/**
 * Cliente HTTP central. Devuelve `data` en éxito o lanza ApiError con el mensaje
 * del backend. Un 401 con sesión activa limpia la sesión mediante el handler global.
 */
export async function apiRequest(path, { method = 'GET', body, isForm = false, signal } = {}) {
  const headers = { Accept: 'application/json' };
  const hadToken = Boolean(accessToken);

  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_ORIGIN}${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body)
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'No hay conexión con el servidor. Revisa tu red e intenta de nuevo.');
  }

  const payload = await parseResponse(response);

  if (!response.ok) {
    if (response.status === 401 && hadToken) unauthorizedHandler?.();
    throw new ApiError(
      response.status,
      payload?.error?.code || 'REQUEST_FAILED',
      payload?.error?.message || defaultMessage(response.status),
      payload?.error?.details
    );
  }

  return payload?.data ?? null;
}

export function getFirstValidationMessage(error) {
  if (!(error instanceof ApiError)) return '';
  return error.details?.[0]?.message || '';
}
