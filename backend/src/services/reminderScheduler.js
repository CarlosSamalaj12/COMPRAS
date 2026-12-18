import { settingsModel } from '../models/settingsModel.js';
import { userModel } from '../models/userModel.js';
import { todayDateOnly } from '../utils/dates.js';
import { pushService } from './pushService.js';
import { requestService } from './requestService.js';

const LAST_SENT_KEY = 'daily_reminder_last_sent_date';
const CHECK_INTERVAL_MS = 60 * 1000;

let timer = null;

function localClockHHMM(now = new Date()) {
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

function buildReminderCopy(counts) {
  const parts = [];
  if (counts.overdue > 0) {
    parts.push(`${counts.overdue} ${counts.overdue === 1 ? 'atrasada' : 'atrasadas'}`);
  }
  if (counts.dueToday > 0) {
    parts.push(`${counts.dueToday} ${counts.dueToday === 1 ? 'solicitud para hoy' : 'solicitudes para hoy'}`);
  }
  if (counts.dailyTodayPending > 0) {
    parts.push(
      `${counts.dailyTodayPending} ${counts.dailyTodayPending === 1 ? 'compra del día' : 'compras del día'}`
    );
  }
  if (parts.length === 0) return null;
  return `Tienes ${parts.join(', ')}. Toca para dar seguimiento.`;
}

export async function dispatchDailyReminder({ force = false, actor = null } = {}) {
  const today = todayDateOnly();
  const config = requestService.getReminderConfig();

  if (!force) {
    if (!config.enabled) return { sent: false, reason: 'disabled' };
    if (localClockHHMM() < config.time) return { sent: false, reason: 'before_time' };
    const lastSent = settingsModel.getJson(LAST_SENT_KEY, '');
    if (lastSent.value === today) return { sent: false, reason: 'already_sent' };
  }

  const summary = requestService.todaySummary();
  const body = buildReminderCopy(summary.counts);
  if (!body) {
    if (!force) {
      settingsModel.setJson(LAST_SENT_KEY, today, { updatedByName: 'Scheduler' });
    }
    return { sent: false, reason: 'nothing_pending', counts: summary.counts };
  }

  const recipients = actor && force ? [actor.id] : userModel.listPurchasingStaffIds();
  if (recipients.length === 0) return { sent: false, reason: 'no_recipients' };

  if (!force) {
    settingsModel.setJson(LAST_SENT_KEY, today, { updatedByName: 'Scheduler' });
  }

  const result = await pushService.sendToUsers(recipients, {
    title:
      summary.counts.overdue > 0
        ? 'Compras atrasadas y pendientes hoy'
        : 'Compras pendientes para hoy',
    body,
    url: '/today',
    tag: `daily-reminder-${today}`,
    type: 'reminder:daily'
  });

  return { sent: true, counts: summary.counts, result };
}

export function startReminderScheduler() {
  if (timer) return;
  const tick = () => {
    void dispatchDailyReminder().catch((error) => {
      console.error('[reminder] Error ejecutando alerta diaria:', error);
    });
  };
  // Primera verificación tras 15s de arranque y luego cada minuto.
  setTimeout(tick, 15_000).unref();
  timer = setInterval(tick, CHECK_INTERVAL_MS);
  timer.unref();
}

export function stopReminderScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
