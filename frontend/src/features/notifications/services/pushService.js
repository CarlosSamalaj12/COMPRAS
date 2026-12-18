import { apiRequest } from '../../../services/httpClient.js';
import { isIOSDevice, isStandaloneMode } from '../../../services/pwaService.js';

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }
  return outputArray;
}

export function pushSupport() {
  const supported =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;
  return { supported, isIOS: isIOSDevice(), standalone: isStandaloneMode() };
}

export async function getPushState() {
  const { supported, isIOS, standalone } = pushSupport();
  if (!supported) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      isIOS,
      standalone,
      message: 'Este navegador no soporta notificaciones push.'
    };
  }

  let registration;
  try {
    registration = await navigator.serviceWorker.ready;
  } catch {
    registration = null;
  }
  const subscription = registration ? await registration.pushManager.getSubscription() : null;

  return {
    supported: true,
    permission: Notification.permission,
    subscribed: Boolean(subscription),
    isIOS,
    standalone,
    message: null
  };
}

export async function enablePush() {
  const { supported, isIOS, standalone } = pushSupport();
  if (!supported) {
    throw new Error('Este navegador no soporta notificaciones push.');
  }
  if (isIOS && !standalone) {
    throw new Error('En iPhone o iPad primero agrega Compras a la pantalla de inicio y abre la app desde ahí.');
  }
  if (Notification.permission === 'denied') {
    throw new Error('Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador o del sistema.');
  }

  const config = await apiRequest('/api/push/public-key');
  if (!config?.configured || !config.publicKey) {
    throw new Error('El servidor no tiene configuradas las llaves de notificaciones push.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('No se concedió el permiso de notificaciones.');
  }

  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) await existing.unsubscribe();

  let subscription;
  try {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.publicKey)
    });
  } catch {
    throw new Error(
      'El navegador rechazó la suscripción push. El modo incógnito no lo permite: usa una ventana normal, instala la app si es iOS y revisa los permisos de notificaciones.'
    );
  }

  await apiRequest('/api/push/subscriptions', {
    method: 'POST',
    body: { subscription: subscription.toJSON(), userAgent: navigator.userAgent }
  });

  return getPushState();
}

export async function disablePush() {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return getPushState();

  try {
    await apiRequest('/api/push/subscriptions', {
      method: 'DELETE',
      body: { endpoint: subscription.endpoint }
    });
  } finally {
    await subscription.unsubscribe();
  }
  return getPushState();
}

export async function sendTestPush() {
  return apiRequest('/api/push/test', { method: 'POST' });
}
