import { Server } from 'socket.io';
import { isAllowedOrigin } from '../config/env.js';
import { SOCKET_EVENTS } from '../config/constants.js';
import { userModel } from '../models/userModel.js';
import { verifyAccessToken } from '../utils/tokens.js';

let io = null;

export const ROOMS = Object.freeze({
  purchasing: 'purchasing',
  user: (id) => `user:${id}`,
  area: (id) => `area:${id}`
});

function roomsForRequest(request) {
  const rooms = [ROOMS.purchasing];
  if (request.areaId != null) rooms.push(ROOMS.area(request.areaId));
  if (request.requesterId != null) rooms.push(ROOMS.user(request.requesterId));
  if (request.assignedToId != null) rooms.push(ROOMS.user(request.assignedToId));
  return rooms;
}

function emitToRooms(rooms, event, payload) {
  if (!io) return;
  let target = io;
  for (const room of rooms) target = target.to(room);
  target.emit(event, payload);
}

export function initSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        return callback(null, isAllowedOrigin(origin));
      },
      methods: ['GET', 'POST']
    },
    serveClient: false
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('UNAUTHORIZED'));
      const payload = verifyAccessToken(token);
      const user = userModel.findById(Number(payload.sub));
      if (!user || !user.active) return next(new Error('UNAUTHORIZED'));
      socket.user = user;
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role, areaId } = socket.user;
    socket.join(ROOMS.user(id));
    socket.join(`role:${role}`);
    if (areaId != null) socket.join(ROOMS.area(areaId));
    if (role === 'compras' || role === 'admin' || role === 'autorizador') socket.join(ROOMS.purchasing);

    socket.emit('socket:ready', { userId: id, connectedAt: new Date().toISOString() });
  });

  return io;
}

export function closeSocket() {
  if (io) {
    io.close();
    io = null;
  }
}

export function emitRequestCreated(request) {
  emitToRooms(roomsForRequest(request), SOCKET_EVENTS.REQUEST_CREATED, request);
}

export function emitRequestUpdated(request, previousStatus = null) {
  emitToRooms(roomsForRequest(request), SOCKET_EVENTS.REQUEST_UPDATED, {
    ...request,
    previousStatus
  });
}

export function emitApprovalRequested(request, recipientIds = []) {
  if (!io || !request) return;
  const rooms =
    recipientIds.length > 0
      ? recipientIds.map((id) => ROOMS.user(id))
      : ['role:autorizador', 'role:admin'];
  emitToRooms(rooms, SOCKET_EVENTS.APPROVAL_REQUESTED, {
    request,
    requestedByName: request.approvalRequestedByName,
    note: request.approvalRequestNote,
    at: new Date().toISOString()
  });
}

export function emitApprovalDecided(request, decision, recipientIds = []) {
  if (!io || !request) return;
  const rooms =
    recipientIds.length > 0
      ? recipientIds.map((id) => ROOMS.user(id))
      : [ROOMS.purchasing];
  emitToRooms(rooms, SOCKET_EVENTS.APPROVAL_DECIDED, {
    request,
    decision,
    decidedByName: request.approvalDecidedByName,
    note: request.approvalDecisionNote,
    at: new Date().toISOString()
  });
}

export function emitReceiptUpdated(request, status, actorName = '') {
  if (!io || !request) return;
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.RECEIPT_UPDATED, {
    request,
    receiptStatus: status,
    actorName,
    note: request.receiptNote,
    at: new Date().toISOString()
  });
}

export function emitRequestNudged(request, actorName = '', note = '') {
  if (!io || !request) return;
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.REQUEST_NUDGED, {
    request,
    actorName,
    note,
    nudgeCount: request.nudgeCount,
    at: new Date().toISOString()
  });
}

export function emitArchiveConfigUpdated(config) {
  if (!io) return;
  io.emit(SOCKET_EVENTS.ARCHIVE_CONFIG_UPDATED, config);
}

export function emitReminderConfigUpdated(config) {
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.REMINDER_CONFIG_UPDATED, config);
}

export function emitReportUpdated() {
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.REPORT_UPDATED, { at: new Date().toISOString() });
}

export function emitDailyChanged(payload) {
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.DAILY_CHANGED, payload);
}

export function emitActivityCreated(entry) {
  emitToRooms([ROOMS.purchasing], SOCKET_EVENTS.ACTIVITY_CREATED, entry);
}

async function syncUserSocketRooms(user) {
  if (!io || !user?.id) return;
  const sockets = await io.in(ROOMS.user(user.id)).fetchSockets();
  for (const sock of sockets) {
    if (!user.active) {
      sock.disconnect(true);
      continue;
    }
    sock.user = user;
    for (const room of sock.rooms) {
      if (room === sock.id || room === ROOMS.user(user.id)) continue;
      if (room.startsWith('area:') || room.startsWith('role:') || room === ROOMS.purchasing) {
        sock.leave(room);
      }
    }
    sock.join(`role:${user.role}`);
    if (user.areaId != null) sock.join(ROOMS.area(user.areaId));
    if (user.role === 'compras' || user.role === 'admin' || user.role === 'autorizador') {
      sock.join(ROOMS.purchasing);
    }
  }
}

export function emitUserUpdated(user) {
  if (!io || !user) return;
  emitToRooms(
    [ROOMS.user(user.id), 'role:admin', 'role:autorizador', ROOMS.purchasing],
    SOCKET_EVENTS.USER_UPDATED,
    user
  );
  void syncUserSocketRooms(user).catch((err) => console.error('[socket] syncUserSocketRooms:', err));
}

export function emitUserDeleted(userId) {
  if (!io || userId == null) return;
  emitToRooms(
    [ROOMS.user(userId), 'role:admin', 'role:autorizador', ROOMS.purchasing],
    SOCKET_EVENTS.USER_DELETED,
    { id: userId }
  );
  void io
    .in(ROOMS.user(userId))
    .fetchSockets()
    .then((sockets) => sockets.forEach((sock) => sock.disconnect(true)))
    .catch((err) => console.error('[socket] disconnectUser:', err));
}

export function emitAreaChanged(payload) {
  if (!io) return;
  io.emit(SOCKET_EVENTS.AREA_CHANGED, payload);
}

export function emitSupplierChanged(payload) {
  if (!io) return;
  io.emit(SOCKET_EVENTS.SUPPLIER_CHANGED, payload);
}

export function emitTemplateChanged(payload) {
  if (!io) return;
  const rooms = [ROOMS.purchasing];
  if (payload?.areaId != null) rooms.push(ROOMS.area(payload.areaId));
  emitToRooms(rooms, SOCKET_EVENTS.TEMPLATE_CHANGED, payload);
}

export function emitPasskeyChanged(userId) {
  if (!io || userId == null) return;
  emitToRooms([ROOMS.user(userId)], SOCKET_EVENTS.PASSKEY_CHANGED, { userId, at: new Date().toISOString() });
}
