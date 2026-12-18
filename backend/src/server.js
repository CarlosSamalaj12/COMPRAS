import http from 'node:http';
import app from './app.js';
import { closeDatabase } from './config/database.js';
import { env } from './config/env.js';
import { seedDatabase } from './seeds/index.js';
import { startReminderScheduler, stopReminderScheduler } from './services/reminderScheduler.js';
import { closeSocket, initSocket } from './services/socketService.js';

const server = http.createServer(app);
initSocket(server);

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[server] ${signal} recibido. Cerrando...`);
  stopReminderScheduler();
  closeSocket();
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function start() {
  await seedDatabase({ quiet: false });
  startReminderScheduler();
  server.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[server] API lista en ${env.PUBLIC_BASE_URL} (escuchando en 0.0.0.0:${env.PORT})`);
    console.log(`[server] Socket.io escuchando en el mismo puerto ${env.PORT}`);
    console.log(`[server] Storage: ${env.STORAGE_DRIVER.toUpperCase()}`);
  });
}

start().catch((error) => {
  console.error('[server] No se pudo iniciar:', error);
  process.exit(1);
});
