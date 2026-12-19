import webpush from 'web-push';
import { env } from '../config/env.js';
import { pushSubscriptionModel } from '../models/pushSubscriptionModel.js';
import { AppError, badRequest } from '../utils/AppError.js';

const configured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

/**
 * Apple APNs (web.push.apple.com) rechaza subjects con dominios `.local` o `localhost` (400 BadJwtToken).
 * Si VAPID_SUBJECT apunta a un dominio local pero existe un dominio HTTPS real en PUBLIC_BASE_URL
 * o CORS_ORIGINS, usamos ese dominio HTTPS automáticamente para garantizar entrega en iPhone/iPad.
 */
function resolveVapidSubject() {
  const raw = String(env.VAPID_SUBJECT || '').trim();
  const isLocalSubject = !raw || /(\.local\b|localhost\b|127\.0\.0\.1)/i.test(raw);
  if (!isLocalSubject) return raw;

  const candidates = [env.PUBLIC_BASE_URL, ...env.corsOrigins, ...env.webAuthnOrigins];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' && !/(\.local$|localhost$|^\d+\.\d+\.\d+\.\d+$)/i.test(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // Ignora URLs no válidas.
    }
  }
  return raw || 'mailto:admin@compras.local';
}

const vapidSubject = resolveVapidSubject();

if (configured) {
  webpush.setVapidDetails(vapidSubject, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  if (/(\.local\b|localhost\b)/i.test(vapidSubject)) {
    console.warn(
      `[push] VAPID_SUBJECT usa un dominio local (${vapidSubject}). Apple APNs (iPhone/iPad) puede rechazar envíos; configura un correo o dominio HTTPS real en VAPID_SUBJECT.`
    );
  }
} else {
  console.warn('[push] Web Push desactivado: faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en .env');
}

function toWebPushSubscription(row) {
  return {
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth }
  };
}

function assertConfigured() {
  if (!configured) {
    throw new AppError(
      503,
      'PUSH_NOT_CONFIGURED',
      'Las notificaciones push no están configuradas en el servidor (faltan las llaves VAPID).'
    );
  }
}

function validateSubscription(subscription) {
  const endpoint = subscription?.endpoint;
  const p256dh = subscription?.keys?.p256dh;
  const auth = subscription?.keys?.auth;
  if (typeof endpoint !== 'string' || !/^https:\/\//.test(endpoint) || !p256dh || !auth) {
    throw badRequest('La suscripción push no es válida.');
  }
  return { endpoint, p256dh, auth };
}

function detectPushProvider(endpoint = '') {
  try {
    const host = new URL(endpoint).hostname.toLowerCase();
    if (host.includes('push.apple.com')) return 'Apple APNs';
    if (host.includes('fcm.googleapis.com') || host.includes('android.googleapis.com')) return 'Google FCM';
    if (host.includes('push.services.mozilla.com')) return 'Mozilla Push';
    if (host.includes('notify.windows.com')) return 'Windows WNS';
    return host;
  } catch {
    return 'Proveedor push';
  }
}

async function sendToSubscription(row, payload) {
  const provider = detectPushProvider(row.endpoint);
  try {
    const response = await webpush.sendNotification(toWebPushSubscription(row), JSON.stringify(payload), {
      TTL: 3600,
      urgency: payload.urgency || 'high'
    });
    return { sent: true, expired: false, statusCode: response?.statusCode || 201, detail: '', provider };
  } catch (error) {
    const statusCode = error?.statusCode ?? 0;
    const detail = String(error?.body || error?.message || '').slice(0, 180);
    if (statusCode === 404 || statusCode === 410) {
      // 410 = suscripción expirada. Un 404 en una suscripción recién creada puede ser
      // propagación del servicio push: se conserva para permitir reintentar la prueba.
      const ageMs = row.createdAt ? Date.now() - new Date(row.createdAt).getTime() : Number.POSITIVE_INFINITY;
      const shouldRemove = statusCode === 410 || ageMs > 60_000;
      console.warn(
        `[push] Suscripción ${row.id} (${provider}) ${statusCode === 410 ? 'expirada' : 'desconocida'} (${statusCode}); ${shouldRemove ? 'se elimina' : 'se conserva por ser reciente'}: ${detail}`
      );
      if (shouldRemove) pushSubscriptionModel.removeById(row.id);
      return { sent: false, expired: shouldRemove, statusCode, detail, provider };
    }
    console.error(`[push] Error al enviar a la suscripción ${row.id} (${provider}):`, statusCode || error?.message, detail);
    return { sent: false, expired: false, statusCode, detail, provider };
  }
}

export const pushService = {
  isConfigured: () => configured,

  getPublicKey() {
    assertConfigured();
    return env.VAPID_PUBLIC_KEY;
  },

  subscribe(userId, subscription, userAgent = '') {
    assertConfigured();
    const { endpoint, p256dh, auth } = validateSubscription(subscription);
    return pushSubscriptionModel.upsert({
      userId,
      endpoint,
      p256dh,
      auth,
      userAgent: String(userAgent).slice(0, 300)
    });
  },

  unsubscribe(userId, endpoint) {
    if (typeof endpoint !== 'string' || !endpoint) throw badRequest('Falta el endpoint de la suscripción.');
    return pushSubscriptionModel.removeByEndpoint(endpoint, userId);
  },

  async sendToUsers(userIds, payload) {
    if (!configured) return { sent: 0, failed: 0, expired: 0 };

    const uniqueIds = [...new Set(userIds.filter((id) => id != null))];
    const subscriptions = uniqueIds.flatMap((userId) => pushSubscriptionModel.listByUserId(userId));
    if (subscriptions.length === 0) return { sent: 0, failed: 0, expired: 0 };

    const results = await Promise.all(subscriptions.map((row) => sendToSubscription(row, payload)));
    return {
      sent: results.filter((result) => result.sent).length,
      failed: results.filter((result) => !result.sent && !result.expired).length,
      expired: results.filter((result) => result.expired).length
    };
  },

  async sendTest(user, { endpoint = '', delaySeconds = 0 } = {}) {
    assertConfigured();
    const allSubscriptions = pushSubscriptionModel.listByUserId(user.id);
    if (allSubscriptions.length === 0) {
      throw new AppError(
        400,
        'PUSH_NOT_SUBSCRIBED',
        'Este usuario no tiene dispositivos suscritos. Desactiva y vuelve a activar las notificaciones.'
      );
    }

    const targets = endpoint
      ? allSubscriptions.filter((row) => row.endpoint === endpoint)
      : allSubscriptions;

    if (endpoint && targets.length === 0) {
      throw new AppError(
        400,
        'PUSH_DEVICE_NOT_SYNCED',
        'Este dispositivo no está registrado en el servidor. Toca «Desactivar» y vuelve a activar las notificaciones.'
      );
    }

    const provider = detectPushProvider(targets[0]?.endpoint || '');
    const delay = Math.max(0, Math.min(15, Math.floor(Number(delaySeconds) || 0)));

    const buildPayload = () => ({
      title: 'Compras · Prueba de aviso',
      body: `Hola ${user.name}, tus notificaciones push están funcionando correctamente.`,
      url: '/profile',
      tag: `push-test-${Date.now()}`,
      type: 'push:test',
      urgency: 'high'
    });

    if (delay > 0) {
      setTimeout(() => {
        const payload = buildPayload();
        void Promise.all(targets.map((row) => sendToSubscription(row, payload)))
          .then((results) => {
            const ok = results.filter((r) => r.sent).length;
            console.log(
              `[push] Prueba diferida (${delay}s) para usuario ${user.id} (${provider}): ${ok}/${results.length} enviados.`
            );
          })
          .catch((err) => console.error('[push] Prueba diferida falló:', err));
      }, delay * 1000).unref();

      return {
        scheduled: true,
        delaySeconds: delay,
        provider,
        sent: 0,
        failed: 0,
        statusCode: 202
      };
    }

    const results = await Promise.all(targets.map((row) => sendToSubscription(row, buildPayload())));
    const sent = results.filter((result) => result.sent).length;

    if (sent === 0) {
      const firstFail = results.find((result) => !result.sent);
      const isBadJwt =
        firstFail?.statusCode === 400 && /BadJwtToken|VapidPkHashMismatch|InvalidToken/i.test(firstFail.detail || '');
      const hint = isBadJwt
        ? `${provider} rechazó el certificado VAPID (HTTP 400). Revisa VAPID_SUBJECT en el servidor.`
        : firstFail?.statusCode === 410 || firstFail?.statusCode === 404
          ? `La suscripción en ${provider} expiró (HTTP ${firstFail.statusCode}). Desactiva y vuelve a activar las notificaciones.`
          : `No se pudo entregar el aviso en ${provider}${firstFail?.statusCode ? ` (HTTP ${firstFail.statusCode})` : ''}. Desactiva y vuelve a activar las notificaciones.`;
      throw new AppError(502, 'PUSH_SEND_FAILED', hint);
    }

    const firstOk = results.find((result) => result.sent);
    return {
      scheduled: false,
      delaySeconds: 0,
      provider: firstOk?.provider || provider,
      statusCode: firstOk?.statusCode || 201,
      sent,
      failed: results.length - sent
    };
  }
};
