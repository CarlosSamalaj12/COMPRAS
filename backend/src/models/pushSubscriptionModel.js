import { all, get, run } from '../config/database.js';
import { nowIso } from '../utils/dates.js';

function toSubscription(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    userAgent: row.user_agent,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const pushSubscriptionModel = {
  upsert({ userId, endpoint, p256dh, auth, userAgent = '' }) {
    const now = nowIso();
    run(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET
         user_id = excluded.user_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         user_agent = excluded.user_agent,
         updated_at = excluded.updated_at`,
      [userId, endpoint, p256dh, auth, userAgent, now, now]
    );
    return toSubscription(get('SELECT * FROM push_subscriptions WHERE endpoint = ?', [endpoint]));
  },

  listByUserId(userId) {
    return all('SELECT * FROM push_subscriptions WHERE user_id = ?', [userId]).map(toSubscription);
  },

  removeByEndpoint(endpoint, userId) {
    return run('DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?', [endpoint, userId]).changes > 0;
  },

  removeById(id) {
    return run('DELETE FROM push_subscriptions WHERE id = ?', [id]).changes > 0;
  }
};
