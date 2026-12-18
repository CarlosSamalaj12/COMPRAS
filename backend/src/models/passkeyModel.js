import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toPasskey(row) {
  if (!row) return null;
  let transports = [];
  try {
    transports = row.transports ? JSON.parse(row.transports) : [];
  } catch {
    transports = [];
  }
  return {
    id: row.id,
    userId: row.user_id,
    credentialId: row.credential_id,
    publicKey: row.public_key,
    counter: Number(row.counter ?? 0),
    transports,
    deviceType: row.device_type || 'singleDevice',
    backedUp: Boolean(row.backed_up),
    deviceName: row.device_name || 'Dispositivo biométrico',
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at || null
  };
}

function toSafePasskey(passkey) {
  if (!passkey) return null;
  return {
    id: passkey.id,
    deviceName: passkey.deviceName,
    deviceType: passkey.deviceType,
    backedUp: passkey.backedUp,
    transports: passkey.transports,
    createdAt: passkey.createdAt,
    lastUsedAt: passkey.lastUsedAt
  };
}

export const passkeyModel = {
  listByUser(userId) {
    return all(
      'SELECT * FROM user_passkeys WHERE user_id = ? ORDER BY COALESCE(last_used_at, created_at) DESC, id DESC',
      [userId]
    ).map((row) => toSafePasskey(toPasskey(row)));
  },

  listRawByUser(userId) {
    return all('SELECT * FROM user_passkeys WHERE user_id = ?', [userId]).map(toPasskey);
  },

  findByCredentialId(credentialId) {
    return toPasskey(get('SELECT * FROM user_passkeys WHERE credential_id = ?', [credentialId]));
  },

  findByIdForUser(id, userId) {
    return toPasskey(get('SELECT * FROM user_passkeys WHERE id = ? AND user_id = ?', [id, userId]));
  },

  create({
    userId,
    credentialId,
    publicKey,
    counter = 0,
    transports = [],
    deviceType = 'singleDevice',
    backedUp = false,
    deviceName = ''
  }) {
    const now = nowIso();
    const result = run(
      `INSERT INTO user_passkeys (
         user_id, credential_id, public_key, counter, transports,
         device_type, backed_up, device_name, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        credentialId,
        publicKey,
        counter,
        JSON.stringify(transports ?? []),
        deviceType,
        backedUp ? 1 : 0,
        deviceName || 'Dispositivo biométrico',
        now
      ]
    );
    return toSafePasskey(toPasskey(get('SELECT * FROM user_passkeys WHERE id = ?', [result.lastInsertRowid])));
  },

  touchUsage(id, counter) {
    run('UPDATE user_passkeys SET counter = ?, last_used_at = ? WHERE id = ?', [
      counter,
      nowIso(),
      id
    ]);
  },

  remove(id, userId) {
    const result = run('DELETE FROM user_passkeys WHERE id = ? AND user_id = ?', [id, userId]);
    return result.changes > 0;
  }
};
