import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration
} from '@simplewebauthn/browser';
import { apiRequest } from '../../../services/httpClient.js';

const IP_HOST_RE = /^(\d{1,3}\.){3}\d{1,3}$|^\[.*\]$/;

export function getDeviceBiometricLabel() {
  if (typeof navigator === 'undefined') return 'Huella / Face ID';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad/i.test(ua)) return 'Face ID / Touch ID';
  if (/Android/i.test(ua)) return 'Huella / Rostro';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Touch ID';
  return 'Huella / Face ID';
}

export function getSuggestedDeviceName() {
  if (typeof navigator === 'undefined') return 'Dispositivo biométrico';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone · Face ID / Touch ID';
  if (/iPad/i.test(ua)) return 'iPad · Face ID / Touch ID';
  if (/Android/i.test(ua)) return 'Android · Huella / Rostro';
  if (/Windows/i.test(ua)) return 'PC Windows · Windows Hello';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac · Touch ID';
  return 'Navegador biométrico';
}

export function getBiometricEnvironment() {
  if (typeof window === 'undefined') {
    return { supported: false, secureDomain: false, label: 'Huella / Face ID', reason: '' };
  }

  const label = getDeviceBiometricLabel();
  const supported = browserSupportsWebAuthn();
  const hostname = window.location.hostname || '';
  const isLocalhost = hostname === 'localhost';
  const isIp = IP_HOST_RE.test(hostname);
  const secureDomain = Boolean(window.isSecureContext) && !isIp && (isLocalhost || window.location.protocol === 'https:');

  let reason = '';
  if (!supported) {
    reason = 'Este navegador no soporta inicio de sesión biométrico (WebAuthn).';
  } else if (!secureDomain) {
    reason = 'Para usar huella o Face ID abre la app desde una dirección HTTPS con dominio (o localhost en PC).';
  }

  return { supported, secureDomain, label, reason };
}

export async function isPlatformAuthenticatorAvailable() {
  try {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function formatPasskeyError(error) {
  if (!error) return 'No se pudo completar la verificación biométrica.';
  if (error.name === 'NotAllowedError') {
    return 'Verificación biométrica cancelada o tiempo agotado.';
  }
  if (error.name === 'InvalidStateError') {
    return 'Este dispositivo ya tiene activada la huella / Face ID para tu cuenta.';
  }
  if (error.name === 'SecurityError') {
    return 'La biometría requiere abrir la app desde un dominio HTTPS válido.';
  }
  return error.message || 'No se pudo completar la verificación biométrica.';
}

const deviceEnrolledKey = (userId) => `compras_passkey_enrolled_${userId}`;
const promptDismissedKey = (userId) => `compras_passkey_prompt_dismissed_${userId}`;

export function markDeviceEnrolled(userId, enrolled = true) {
  if (!userId) return;
  try {
    if (enrolled) localStorage.setItem(deviceEnrolledKey(userId), '1');
    else localStorage.removeItem(deviceEnrolledKey(userId));
  } catch {
    // Sin acceso a localStorage.
  }
}

export function isDeviceEnrolled(userId) {
  if (!userId) return false;
  try {
    return localStorage.getItem(deviceEnrolledKey(userId)) === '1';
  } catch {
    return false;
  }
}

export function dismissBiometricPrompt(userId) {
  if (!userId) return;
  try {
    localStorage.setItem(promptDismissedKey(userId), '1');
  } catch {
    // Sin acceso a localStorage.
  }
}

export function isBiometricPromptDismissed(userId) {
  if (!userId) return false;
  try {
    return localStorage.getItem(promptDismissedKey(userId)) === '1';
  } catch {
    return false;
  }
}

export const passkeyApi = {
  list: () => apiRequest('/api/auth/passkeys').then((data) => data.items || []),

  async register(userId, deviceName = getSuggestedDeviceName()) {
    const { options } = await apiRequest('/api/auth/passkeys/register/options', { method: 'POST' });
    const response = await startRegistration({ optionsJSON: options });
    const data = await apiRequest('/api/auth/passkeys/register/verify', {
      method: 'POST',
      body: { response, deviceName }
    });
    markDeviceEnrolled(userId, true);
    return data.passkey;
  },

  async authenticate() {
    const { challengeId, options } = await apiRequest('/api/auth/passkeys/login/options', {
      method: 'POST'
    });
    const response = await startAuthentication({ optionsJSON: options });
    return apiRequest('/api/auth/passkeys/login/verify', {
      method: 'POST',
      body: { challengeId, response }
    });
  },

  remove: (id) => apiRequest(`/api/auth/passkeys/${id}`, { method: 'DELETE' })
};
