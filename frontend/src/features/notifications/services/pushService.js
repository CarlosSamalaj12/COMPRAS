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

function detectProviderLabel(endpoint = '') {
  if (!endpoint) return '';
  try {
    const host = new URL(endpoint).hostname.toLowerCase();
    if (host.includes('push.apple.com')) return 'Apple APNs';
    if (host.includes('fcm.googleapis.com') || host.includes('android.googleapis.com')) return 'Google FCM';
    if (host.includes('push.services.mozilla.com')) return 'Mozilla Push';
    if (host.includes('notify.windows.com')) return 'Windows WNS';
    return host;
  } catch {
    return '';
  }
}

async function querySwVersion(registration) {
  const worker = registration?.active;
  if (!worker || typeof MessageChannel === 'undefined') return '';
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => resolve('v1.0.0 (anterior)'), 500);
    channel.port1.onmessage = (event) => {
      window.clearTimeout(timer);
      resolve(event.data?.version || '');
    };
    try {
      worker.postMessage({ type: 'GET_SW_VERSION' }, [channel.port2]);
    } catch {
      window.clearTimeout(timer);
      resolve('');
    }
  });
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
      provider: '',
      swVersion: '',
      message: 'Este navegador no soporta notificaciones push.'
    };
  }

  let registration;
  try {
    registration = await navigator.serviceWorker.ready;
    registration.update().catch(() => {});
  } catch {
    registration = null;
  }
  const subscription = registration ? await registration.pushManager.getSubscription() : null;
  const swVersion = registration ? await querySwVersion(registration) : '';

  return {
    supported: true,
    permission: Notification.permission,
    subscribed: Boolean(subscription),
    isIOS,
    standalone,
    provider: detectProviderLabel(subscription?.endpoint || ''),
    swVersion,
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
    throw new Error(
      isIOS
        ? 'Las notificaciones están bloqueadas. Ve a Ajustes → Notificaciones → Compras y actívalas.'
        : 'El navegador bloqueó las notificaciones para este sitio. Haz clic en el ícono de ajustes/candado junto a la dirección web → Notificaciones → Permitir y recarga la página.'
    );
  }

  const config = await apiRequest('/api/push/public-key');
  if (!config?.configured || !config.publicKey) {
    throw new Error('El servidor no tiene configuradas las llaves de notificaciones push.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? isIOS
          ? 'Permiso denegado. Actívalo en Ajustes → Notificaciones → Compras.'
          : 'Permiso bloqueado en este navegador. Haz clic en el ícono junto a la URL (barra de dirección) → Notificaciones → Permitir y vuelve a intentar.'
        : 'No se concedió el permiso (el cuadro fue cerrado o bloqueado por el navegador). Haz clic en el ícono de permisos junto a la URL y permite Notificaciones.'
    );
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

export async function sendTestPush({ delaySeconds = 0 } = {}) {
  let endpoint = '';
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        endpoint = subscription.endpoint;
        // Re-sincroniza silenciosamente por si el servidor se reinició o cambió de base de datos.
        await apiRequest('/api/push/subscriptions', {
          method: 'POST',
          body: { subscription: subscription.toJSON(), userAgent: navigator.userAgent }
        }).catch(() => {});
      }
    } catch {
      // Si no se puede leer la suscripción local, el backend probará las registradas del usuario.
    }
  }
  return apiRequest('/api/push/test', {
    method: 'POST',
    body: {
      ...(endpoint ? { endpoint } : {}),
      ...(delaySeconds > 0 ? { delaySeconds } : {})
    }
  });
}
