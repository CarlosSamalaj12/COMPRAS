import { io } from 'socket.io-client';
import { API_ORIGIN } from './httpClient.js';

let socket = null;

/**
 * Crea (o reutiliza) la conexión Socket.io con el JWT del usuario.
 * El backend valida el token y une el socket a las salas de su rol, área y usuario.
 */
export function connectSocket(token, { onStatus } = {}) {
  if (!token) return null;
  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    return socket;
  }

  socket = io(API_ORIGIN || undefined, {
    auth: { token },
    autoConnect: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 8000,
    timeout: 10000
  });

  socket.on('connect', () => onStatus?.('connected'));
  socket.on('disconnect', () => onStatus?.('disconnected'));
  socket.on('connect_error', () => onStatus?.('disconnected'));
  socket.io.on('reconnect_attempt', () => onStatus?.('connecting'));

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

export function getSocket() {
  return socket;
}
