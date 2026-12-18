import webpush from 'web-push';
import { env } from '../config/env.js';
import { pushSubscriptionModel } from '../models/pushSubscriptionModel.js';
import { AppError, badRequest } from '../utils/AppError.js';

const configured = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

if (configured) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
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

async function sendToSubscription(row, payload) {
  try {
    await webpush.sendNotification(toWebPushSubscription(row), JSON.stringify(payload), {
      TTL: 3600,
      urgency: payload.urgency || 'normal'
    });
    return { sent: true, expired: false };
  } catch (error) {
    const statusCode = error?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      // 410 = suscripción expirada. Un 404 en una suscripción recién creada puede ser
      // propagación del servicio push: se conserva para permitir reintentar la prueba.
      const ageMs = row.createdAt ? Date.now() - new Date(row.createdAt).getTime() : Number.POSITIVE_INFINITY;
      const shouldRemove = statusCode === 410 || ageMs > 60_000;
      console.warn(
        `[push] Suscripción ${row.id} ${statusCode === 410 ? 'expirada' : 'desconocida'} (${statusCode}); ${shouldRemove ? 'se elimina' : 'se conserva por ser reciente'}: ${String(error.body || error.message).slice(0, 160)}`
      );
      if (shouldRemove) pushSubscriptionModel.removeById(row.id);
      return { sent: false, expired: shouldRemove };
    }
    console.error(`[push] Error al enviar a la suscripción ${row.id}:`, statusCode || error?.message);
    return { sent: false, expired: false };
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

  async sendTest(user) {
    assertConfigured();
    const subscriptions = pushSubscriptionModel.listByUserId(user.id);
    if (subscriptions.length === 0) {
      throw new AppError(
        400,
        'PUSH_NOT_SUBSCRIBED',
        'Este usuario no tiene dispositivos suscritos. Activa las notificaciones primero.'
      );
    }

    const payload = {
      title: 'Notificaciones activas',
      body: `Hola ${user.name}, este es un aviso de prueba de Compras.`,
      url: '/profile',
      tag: 'push-test',
      type: 'push:test'
    };
    const results = await Promise.all(subscriptions.map((row) => sendToSubscription(row, payload)));
    const sent = results.filter((result) => result.sent).length;

    if (sent === 0) {
      throw new AppError(
        502,
        'PUSH_SEND_FAILED',
        'No se pudo entregar la notificación. Revisa los permisos del dispositivo e intenta reactivarla.'
      );
    }
    return { sent, failed: results.length - sent };
  }
};
