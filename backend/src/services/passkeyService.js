import crypto from 'node:crypto';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from '@simplewebauthn/server';
import { ACTIVITY_CATEGORIES } from '../config/constants.js';
import { env, isAllowedOrigin } from '../config/env.js';
import { passkeyModel } from '../models/passkeyModel.js';
import { userModel } from '../models/userModel.js';
import { AppError, badRequest, notFound, unauthorized } from '../utils/AppError.js';
import { signAccessToken } from '../utils/tokens.js';
import { activityService } from './activityService.js';
import { emitPasskeyChanged } from './socketService.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const IP_HOST_RE = /^(\d{1,3}\.){3}\d{1,3}$|^\[.*\]$/;

// Retos temporales en memoria (un solo uso, expiran en 5 minutos).
const regChallenges = new Map();
const authChallenges = new Map();

function pruneExpired(store) {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.expiresAt <= now) store.delete(key);
  }
}

function resolveRequestOrigin(req) {
  const originHeader = req.get('origin');
  if (originHeader) return originHeader.trim().replace(/\/+$/, '');
  const forwardedHost = req.get('x-forwarded-host');
  const forwardedProto = req.get('x-forwarded-proto');
  if (forwardedHost) {
    return `${(forwardedProto || 'https').split(',')[0].trim()}://${forwardedHost.split(',')[0].trim()}`;
  }
  const host = req.get('host');
  if (host) return `${req.protocol || 'http'}://${host}`;
  return env.corsOrigins[0] || 'http://localhost:5173';
}

function resolveWebAuthnContext(req) {
  const requestOrigin = resolveRequestOrigin(req);

  if (!isAllowedOrigin(requestOrigin)) {
    throw badRequest('Origen no autorizado para acceso biométrico.');
  }

  let parsed;
  try {
    parsed = new URL(requestOrigin);
  } catch {
    throw badRequest('Origen inválido para acceso biométrico.');
  }

  const hostname = parsed.hostname;
  const isLocalhost = hostname === 'localhost';
  const isIp = IP_HOST_RE.test(hostname);

  if (isIp || (!isLocalhost && parsed.protocol !== 'https:')) {
    throw new AppError(
      400,
      'WEBAUTHN_REQUIRES_HTTPS',
      'La huella y Face ID requieren abrir la app mediante HTTPS con un dominio (o localhost en esta PC). No funcionan sobre una IP local HTTP.'
    );
  }

  const rpID = env.WEBAUTHN_RP_ID || hostname;
  const expectedOrigins =
    env.webAuthnOrigins.length > 0
      ? env.webAuthnOrigins
      : [parsed.origin];

  return {
    rpName: env.WEBAUTHN_RP_NAME || 'Compras',
    rpID,
    expectedOrigins,
    requestOrigin: parsed.origin
  };
}

function guessDeviceName(userAgent = '', provided = '') {
  const clean = String(provided || '').trim().slice(0, 80);
  if (clean) return clean;
  const ua = String(userAgent || '');
  if (/iPhone/i.test(ua)) return 'iPhone · Face ID / Touch ID';
  if (/iPad/i.test(ua)) return 'iPad · Face ID / Touch ID';
  if (/Android/i.test(ua)) return 'Android · Huella / Rostro';
  if (/Windows/i.test(ua)) return 'Windows · Windows Hello';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac · Touch ID';
  return 'Dispositivo biométrico';
}

export const passkeyService = {
  listForUser(userId) {
    return passkeyModel.listByUser(userId);
  },

  async beginRegistration(user, req) {
    pruneExpired(regChallenges);
    const { rpName, rpID, expectedOrigins } = resolveWebAuthnContext(req);
    const existing = passkeyModel.listRawByUser(user.id);

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: new TextEncoder().encode(`compras-user-${user.id}`),
      userName: user.email,
      userDisplayName: user.name,
      attestationType: 'none',
      excludeCredentials: existing.map((item) => ({
        id: item.credentialId,
        transports: item.transports
      })),
      authenticatorSelection: {
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'required',
        authenticatorAttachment: 'platform'
      }
    });

    regChallenges.set(user.id, {
      challenge: options.challenge,
      rpID,
      expectedOrigins,
      expiresAt: Date.now() + CHALLENGE_TTL_MS
    });

    return { options };
  },

  async finishRegistration(user, { response, deviceName = '' }, req) {
    pruneExpired(regChallenges);
    const pending = regChallenges.get(user.id);
    if (!pending) {
      throw badRequest('El registro biométrico expiró. Inténtalo de nuevo.');
    }
    regChallenges.delete(user.id);

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: pending.expectedOrigins,
        expectedRPID: pending.rpID,
        requireUserVerification: true
      });
    } catch (error) {
      throw badRequest(error?.message || 'No se pudo verificar la credencial biométrica.');
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw badRequest('No se pudo confirmar la verificación biométrica.');
    }

    const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
    const publicKeyBase64 = Buffer.from(credential.publicKey).toString('base64url');
    const resolvedName = guessDeviceName(req.get('user-agent'), deviceName);

    const saved = passkeyModel.create({
      userId: user.id,
      credentialId: credential.id,
      publicKey: publicKeyBase64,
      counter: credential.counter,
      transports: credential.transports || response?.response?.transports || [],
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      deviceName: resolvedName
    });

    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'passkey.created',
      tone: 'teal',
      entityType: 'passkey',
      entityId: saved.id,
      title: `Acceso biométrico activado · ${saved.deviceName}`,
      changeSummary: 'Huella / Face ID registrado',
      details: `${user.name} (${user.email})`
    });
    emitPasskeyChanged(user.id);

    return saved;
  },

  async beginAuthentication(req) {
    pruneExpired(authChallenges);
    const { rpID, expectedOrigins } = resolveWebAuthnContext(req);

    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: 'required',
      allowCredentials: []
    });

    const challengeId = crypto.randomUUID();
    authChallenges.set(challengeId, {
      challenge: options.challenge,
      rpID,
      expectedOrigins,
      expiresAt: Date.now() + CHALLENGE_TTL_MS
    });

    return { challengeId, options };
  },

  async finishAuthentication({ challengeId, response }) {
    pruneExpired(authChallenges);
    const pending = authChallenges.get(challengeId);
    if (!pending) {
      throw unauthorized('El reto biométrico expiró. Inténtalo de nuevo.');
    }
    authChallenges.delete(challengeId);

    const credentialId = response?.id;
    if (!credentialId) {
      throw unauthorized('Credencial biométrica inválida.');
    }

    const passkey = passkeyModel.findByCredentialId(credentialId);
    if (!passkey) {
      throw unauthorized('Este dispositivo no está vinculado o su acceso biométrico fue revocado.');
    }

    const user = userModel.findById(passkey.userId);
    if (!user) {
      throw unauthorized('La cuenta vinculada ya no existe.');
    }
    if (!user.active) {
      throw new AppError(403, 'USER_INACTIVE', 'Tu usuario está desactivado. Contacta al administrador.');
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: pending.challenge,
        expectedOrigin: pending.expectedOrigins,
        expectedRPID: pending.rpID,
        requireUserVerification: true,
        credential: {
          id: passkey.credentialId,
          publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
          counter: passkey.counter,
          transports: passkey.transports
        }
      });
    } catch (error) {
      throw unauthorized(error?.message || 'No se pudo validar tu huella o Face ID.');
    }

    if (!verification.verified) {
      throw unauthorized('Verificación biométrica rechazada.');
    }

    passkeyModel.touchUsage(passkey.id, verification.authenticationInfo.newCounter);
    return { token: signAccessToken(user), user };
  },

  removeForUser(user, passkeyId) {
    const existing = passkeyModel.findByIdForUser(passkeyId, user.id);
    if (!existing) throw notFound('Acceso biométrico no encontrado.');
    passkeyModel.remove(passkeyId, user.id);

    activityService.record(user, {
      category: ACTIVITY_CATEGORIES.CONFIG,
      action: 'passkey.deleted',
      tone: 'dark',
      entityType: 'passkey',
      entityId: passkeyId,
      title: `Acceso biométrico revocado · ${existing.deviceName}`,
      changeSummary: 'Dispositivo eliminado',
      details: `${user.name} (${user.email})`
    });
    emitPasskeyChanged(user.id);

    return { id: passkeyId };
  }
};
