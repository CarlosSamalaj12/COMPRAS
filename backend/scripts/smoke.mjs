/* Prueba de humo end-to-end contra una API ya levantada (npm start).
   Uso: npm run smoke   (requiere el servidor en http://localhost:4000) */
import sharp from 'sharp';
import { io } from 'socket.io-client';

const BASE = process.env.SMOKE_BASE_URL || 'http://localhost:4000';
const ADMIN = { email: 'admin@compras.local', password: 'Admin1234!' };
const PURCHASER = { email: 'compras@compras.local', password: 'Compras1234!' };
const REQUESTER = {
  name: 'Encargada de Restaurante',
  email: 'restaurante@compras.local',
  password: 'Restaurante123!'
};

let checks = 0;
function expect(condition, message) {
  if (!condition) throw new Error(`FALLO: ${message}`);
  checks += 1;
  console.log(`  OK  ${message}`);
}

async function api(path, { method = 'GET', token, body, form } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : form ? body : JSON.stringify(body)
  });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();
  return { status: response.status, payload };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(BASE, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    const timer = setTimeout(() => reject(new Error('Timeout conectando Socket.io')), 6000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (error) => {
      clearTimeout(timer);
      reject(new Error(`Socket.io connect_error: ${error.message}`));
    });
  });
}

function waitForEvent(socket, event, predicate = () => true, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error(`Timeout esperando evento ${event}`));
    }, timeoutMs);
    const listener = (payload) => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, listener);
      resolve(payload);
    };
    socket.on(event, listener);
  });
}

async function login(credentials) {
  const response = await api('/api/auth/login', { method: 'POST', body: credentials });
  expect(response.status === 200 && response.payload.data.token, `Login ${credentials.email}`);
  return response.payload.data;
}

function today() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function run() {
  const suffix = Date.now();
  const date = today();

  console.log('\n1) Salud y autenticación');
  const health = await api('/api/health');
  expect(health.status === 200 && health.payload.data.status === 'ok', 'Health check responde ok');

  const adminSession = await login(ADMIN);
  const purchaserSession = await login(PURCHASER);
  const adminToken = adminSession.token;
  const purchaserToken = purchaserSession.token;
  const adminId = adminSession.user.id;

  const badLogin = await api('/api/auth/login', {
    method: 'POST',
    body: { email: ADMIN.email, password: 'incorrecta' }
  });
  expect(badLogin.status === 401 && badLogin.payload.error.code === 'INVALID_CREDENTIALS', 'Login inválido devuelve 401');

  const meAdmin = await api('/api/auth/me', { token: adminToken });
  expect(meAdmin.status === 200 && meAdmin.payload.data.user.role === 'admin', 'GET /auth/me con token de admin');

  console.log('\n2) Áreas y usuarios (admin)');
  const areasResponse = await api('/api/areas?includeInactive=true', { token: adminToken });
  const areas = areasResponse.payload.data.items;
  expect(Array.isArray(areas) && areas.length >= 4, 'Áreas base creadas por la semilla');
  const comprasArea = areas.find((area) => area.name === 'Compras');
  const restauranteArea = areas.find((area) => area.name === 'Restaurante');
  expect(comprasArea?.isPurchasing === true, 'El área Compras está marcada como destino de pedidos');
  expect(restauranteArea && !restauranteArea.isPurchasing, 'El área Restaurante es área solicitante');

  // CRUD temporal de área.
  const tempArea = await api('/api/areas', {
    method: 'POST',
    token: adminToken,
    body: { name: `Área temporal ${suffix}`, description: 'Prueba de humo', isPurchasing: false, active: true }
  });
  expect(tempArea.status === 201 && tempArea.payload.data.area.active, 'Crear área');
  const tempAreaId = tempArea.payload.data.area.id;
  const tempAreaUpdated = await api(`/api/areas/${tempAreaId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { active: false, description: 'Actualizada' }
  });
  expect(tempAreaUpdated.status === 200 && tempAreaUpdated.payload.data.area.active === false, 'Editar y desactivar área');
  const tempAreaDeleted = await api(`/api/areas/${tempAreaId}`, { method: 'DELETE', token: adminToken });
  expect(tempAreaDeleted.status === 200, 'Eliminar área');
  const duplicateArea = await api('/api/areas', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Restaurante', isPurchasing: false, active: true }
  });
  expect(duplicateArea.status === 409, 'Nombre de área duplicado devuelve 409');

  const existingUsers = await api(`/api/users?search=${encodeURIComponent(REQUESTER.email)}`, { token: adminToken });
  let requester = existingUsers.payload.data.items[0];
  if (requester) {
    const updated = await api(`/api/users/${requester.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        name: REQUESTER.name,
        role: 'solicitante',
        areaId: restauranteArea.id,
        active: true,
        password: REQUESTER.password
      }
    });
    expect(updated.status === 200, 'Usuario solicitante de prueba asegurado');
    requester = updated.payload.data.user;
  } else {
    const created = await api('/api/users', {
      method: 'POST',
      token: adminToken,
      body: { ...REQUESTER, role: 'solicitante', areaId: restauranteArea.id, active: true }
    });
    expect(created.status === 201 && created.payload.data.user.id, 'Crear usuario solicitante');
    requester = created.payload.data.user;
  }

  const requesterSession = await login({ email: REQUESTER.email, password: REQUESTER.password });
  const requesterToken = requesterSession.token;
  expect(requesterSession.user.areaName === 'Restaurante', 'El solicitante pertenece a Restaurante');

  const forbiddenUsers = await api('/api/users', { token: requesterToken });
  expect(forbiddenUsers.status === 403, 'Solicitante no puede listar usuarios (403)');

  // CRUD temporal de usuario.
  const tempUser = await api('/api/users', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Usuario temporal',
      email: `temporal.${suffix}@compras.local`,
      password: 'Temporal123!',
      role: 'solicitante',
      areaId: restauranteArea.id,
      active: true
    }
  });
  expect(tempUser.status === 201, 'Crear usuario');
  const tempUserId = tempUser.payload.data.user.id;
  const tempUserUpdated = await api(`/api/users/${tempUserId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { active: false, areaId: comprasArea.id }
  });
  expect(tempUserUpdated.status === 200 && tempUserUpdated.payload.data.user.active === false, 'Editar/desactivar usuario');
  const tempUserDeleted = await api(`/api/users/${tempUserId}`, { method: 'DELETE', token: adminToken });
  expect(tempUserDeleted.status === 200, 'Eliminar usuario');
  const selfDelete = await api(`/api/users/${adminId}`, { method: 'DELETE', token: adminToken });
  expect(selfDelete.status === 403, 'El admin no puede eliminarse a sí mismo');

  console.log('\n3) Socket.io + solicitud con varios productos y fotos .webp');
  const requesterSocket = await connectSocket(requesterToken);
  const purchaserSocket = await connectSocket(purchaserToken);
  const adminSocket = await connectSocket(adminToken);
  expect(requesterSocket.connected && purchaserSocket.connected && adminSocket.connected, 'Sockets autenticados conectados');

  const assigneesResponse = await api(`/api/requests/assignees?areaId=${comprasArea.id}`, { token: requesterToken });
  const assignees = assigneesResponse.payload.data.items;
  expect(assignees.some((person) => person.id === purchaserSession.user.id), 'Lista dinámica de encargados incluye al encargado de Compras');

  const photoBuffer = await sharp({
    create: { width: 120, height: 90, channels: 3, background: { r: 231, g: 163, b: 60 } }
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  const createdForRequester = waitForEvent(requesterSocket, 'request:created');
  const createdForPurchaser = waitForEvent(purchaserSocket, 'request:created');
  const secondPhotoBuffer = await sharp({
    create: { width: 90, height: 120, channels: 3, background: { r: 60, g: 140, b: 90 } }
  })
    .png()
    .toBuffer();

  const form = new FormData();
  form.append('assignedToId', String(purchaserSession.user.id));
  form.append(
    'items',
    JSON.stringify([
      { quantity: 3, description: `Prueba de humo ${suffix}: jitomate para servicio` },
      { quantity: 2, description: 'Cebolla blanca' }
    ])
  );
  form.append('requestDate', date);
  form.append('supplierContact', 'Proveedor de prueba 555-0100');
  form.append('supplierDetails', 'Central de abastos, local 12');
  form.append('notes', 'Entregar antes de las 11:00');
  form.append('photos', new Blob([photoBuffer], { type: 'image/jpeg' }), 'foto-camara.jpg');
  form.append('photos', new Blob([secondPhotoBuffer], { type: 'image/png' }), 'foto-detalle.png');

  const createResponse = await api('/api/requests', { method: 'POST', token: requesterToken, body: form, form: true });
  expect(createResponse.status === 201, 'Crear solicitud con lista de productos y 2 fotos');
  const request = createResponse.payload.data.request;
  expect(request.status === 'No Procesado', 'Estado inicial exacto: "No Procesado"');
  expect(
    Array.isArray(request.items) && request.items.length === 2 && request.items[1].description === 'Cebolla blanca' && request.items[1].quantity === 2,
    'Guarda el listado de productos con cantidad y descripción'
  );
  expect(
    Array.isArray(request.photos) && request.photos.length === 2 && request.photos.every((url) => url.endsWith('.webp')),
    'Guarda las 2 fotografías convertidas a .webp'
  );
  expect(request.photoUrl === request.photos[0], 'La portada es la primera fotografía');
  expect(request.areaName === 'Restaurante' && request.assignedToName.length > 0, 'Guarda área y destinatario');

  for (const photoUrl of request.photos) {
    const photoResponse = await fetch(`${BASE}${photoUrl}`);
    expect(
      photoResponse.status === 200 && photoResponse.headers.get('content-type') === 'image/webp',
      `La foto .webp se sirve con content-type image/webp (${photoUrl.split('/').pop().slice(-12)})`
    );
  }

  const searchItems = await api(`/api/requests?search=${encodeURIComponent('Cebolla blanca')}`, { token: purchaserToken });
  expect(
    searchItems.payload.data.items.some((item) => item.id === request.id && item.items.length === 2),
    'La búsqueda encuentra solicitudes por un producto del listado y devuelve el listado completo'
  );

  const [eventRequester, eventPurchaser] = await Promise.all([createdForRequester, createdForPurchaser]);
  expect(eventRequester.id === request.id && eventPurchaser.id === request.id, 'Evento request:created llega al área y a Compras');

  const missingPhotoForm = new FormData();
  missingPhotoForm.append('assignedToId', String(purchaserSession.user.id));
  missingPhotoForm.append('items', JSON.stringify([{ quantity: 1, description: 'Sin foto' }]));
  missingPhotoForm.append('requestDate', date);
  const missingPhoto = await api('/api/requests', { method: 'POST', token: requesterToken, body: missingPhotoForm, form: true });
  expect(missingPhoto.status === 400, 'Solicitud sin fotografía se rechaza (400)');

  const missingItemsForm = new FormData();
  missingItemsForm.append('assignedToId', String(purchaserSession.user.id));
  missingItemsForm.append('requestDate', date);
  missingItemsForm.append('photos', new Blob([photoBuffer], { type: 'image/jpeg' }), 'foto.jpg');
  const missingItems = await api('/api/requests', { method: 'POST', token: requesterToken, body: missingItemsForm, form: true });
  expect(missingItems.status === 422, 'Solicitud sin productos se rechaza (422)');

  const forbiddenStatus = await api(`/api/requests/${request.id}/status`, {
    method: 'PATCH',
    token: requesterToken,
    body: { status: 'En Transito' }
  });
  expect(forbiddenStatus.status === 403, 'Solicitante no puede cambiar estados (403)');

  console.log('\n4) Cambio de estado con un clic (los 8 estados)');
  const statusUpdates = [];
  const collectUpdate = (payload) => {
    if (payload.id === request.id) statusUpdates.push(payload.status);
  };
  requesterSocket.on('request:updated', collectUpdate);

  const allStatuses = [
    'En Bodega',
    'No Procesado',
    'Entrega parcial',
    'Se Cancelo el pedido',
    'No Autorizado',
    'En Transito',
    'En cotización',
    'Entregado a Depto.'
  ];

  for (const status of allStatuses) {
    const updated = await api(`/api/requests/${request.id}/status`, {
      method: 'PATCH',
      token: purchaserToken,
      body: { status }
    });
    expect(updated.status === 200 && updated.payload.data.request.status === status, `Estado aceptado: ${status}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 350));
  requesterSocket.off('request:updated', collectUpdate);
  expect(
    allStatuses.every((status) => statusUpdates.includes(status)),
    'Todos los cambios de estado llegaron en tiempo real al solicitante'
  );
  expect(requesterSession.token && adminSocket.connected, 'Sesiones activas durante las pruebas');

  const history = await api(`/api/requests/${request.id}/history`, { token: requesterToken });
  expect(history.status === 200 && history.payload.data.items.length === 9, 'Historial: creación + 8 cambios de estado');
  const otherAreaRequest = await api(`/api/requests/${request.id}`, { token: adminToken });
  expect(otherAreaRequest.status === 200, 'Admin puede consultar el detalle');

  console.log('\n5) Reportería en tiempo real');
  const reportEvents = [];
  const onReport = (payload) => reportEvents.push(payload);
  purchaserSocket.on('report:updated', onReport);
  await api(`/api/requests/${request.id}/status`, {
    method: 'PATCH',
    token: purchaserToken,
    body: { status: 'En Bodega', note: 'Movimiento para probar reportería' }
  });
  await new Promise((resolve) => setTimeout(resolve, 250));
  purchaserSocket.off('report:updated', onReport);
  expect(reportEvents.length >= 1, 'Evento report:updated emitido al cambiar un estado');

  // Dejar la solicitud de prueba en el estado final para las métricas.
  const delivered = await api(`/api/requests/${request.id}/status`, {
    method: 'PATCH',
    token: purchaserToken,
    body: { status: 'Entregado a Depto.' }
  });
  expect(delivered.status === 200 && delivered.payload.data.request.status === 'Entregado a Depto.', 'Solicitud de prueba nuevamente entregada');

  const report = await api('/api/reports/summary', { token: purchaserToken });
  expect(report.status === 200, 'Resumen de reportería disponible para Compras');
  const reportData = report.payload.data;
  expect(reportData.byStatus.length === 8, 'El reporte incluye los 8 estados');
  expect(reportData.metrics.total >= 1 && reportData.metrics.entregadas >= 1, 'Métricas: total y entregadas consistentes');
  expect(reportData.byArea.some((row) => row.areaName === 'Restaurante'), 'Desglose por área incluye Restaurante');
  const reportForbidden = await api('/api/reports/summary', { token: requesterToken });
  expect(reportForbidden.status === 403, 'Solicitante no accede a reportería (403)');

  console.log('\n6) Compras del día (lista independiente)');
  const dailyListForbidden = await api(`/api/daily-shopping?date=${date}`, { token: requesterToken });
  expect(dailyListForbidden.status === 403, 'Solicitante no accede a Compras del día (403)');

  // Fecha lejana para no ensuciar las listas reales (las compras ya no se eliminan).
  const dailyTestDate = '2099-12-31';
  const dailyPastCreate = await api('/api/daily-shopping', {
    method: 'POST',
    token: purchaserToken,
    body: { title: `Compra pasada ${suffix}`, quantity: '1', date: '2020-01-01' }
  });
  expect(dailyPastCreate.status === 400, 'No se pueden agregar compras en fechas pasadas (400)');

  const dailyCreatedEvent = waitForEvent(purchaserSocket, 'daily:changed', (payload) => payload.action === 'created' && payload.item?.title === `Hielo ${suffix}`);
  const adminDailyEvent = waitForEvent(adminSocket, 'daily:changed', (payload) => payload.action === 'created' && payload.item?.title === `Hielo ${suffix}`);
  const dailyCreated = await api('/api/daily-shopping', {
    method: 'POST',
    token: purchaserToken,
    body: { title: `Hielo ${suffix}`, quantity: '2 bolsas', notes: 'Para barra', date: dailyTestDate }
  });
  expect(dailyCreated.status === 201 && dailyCreated.payload.data.item.completed === false, 'Agregar compra puntual del día');
  const dailyItem = dailyCreated.payload.data.item;
  const [createdEventA, createdEventB] = await Promise.all([dailyCreatedEvent, adminDailyEvent]);
  expect(createdEventA.item.id === dailyItem.id && createdEventB.item.id === dailyItem.id, 'daily:changed llega a los demás usuarios de Compras');

  const edited = await api(`/api/daily-shopping/${dailyItem.id}`, {
    method: 'PATCH',
    token: purchaserToken,
    body: { title: `Hielo ${suffix} editado`, quantity: '3 bolsas' }
  });
  expect(edited.status === 200 && edited.payload.data.item.title === `Hielo ${suffix} editado`, 'Editar una compra de hoy o futura');

  const toggled = await api(`/api/daily-shopping/${dailyItem.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { completed: true }
  });
  expect(toggled.status === 200 && toggled.payload.data.item.completed === true, 'Marcar “ya se compró” con un clic');
  expect(toggled.payload.data.item.completedByName === 'Administrador', 'Registra quién completó la compra');

  const cancelled = await api(`/api/daily-shopping/${dailyItem.id}`, {
    method: 'PATCH',
    token: purchaserToken,
    body: { cancelled: true }
  });
  expect(
    cancelled.status === 200 && cancelled.payload.data.item.cancelled === true && cancelled.payload.data.item.completed === false,
    'Cancelar una compra la marca como cancelada y quita el check de comprada'
  );

  const dailyList = await api(`/api/daily-shopping?date=${dailyTestDate}`, { token: purchaserToken });
  const listed = dailyList.payload.data.items.find((item) => item.id === dailyItem.id);
  expect(listed?.cancelled === true && dailyList.payload.data.cancelled === 1, 'La lista del día refleja la compra cancelada');
  const dailyDeleted = await api(`/api/daily-shopping/${dailyItem.id}`, { method: 'DELETE', token: purchaserToken });
  expect(
    dailyDeleted.status === 403 && dailyDeleted.payload.error.code === 'DAILY_DELETE_FORBIDDEN',
    'Eliminar una compra del día queda bloqueado (403)'
  );

  console.log('\n7) Web Push (configuración y suscripción)');
  const pushConfig = await api('/api/push/public-key', { token: purchaserToken });
  expect(pushConfig.status === 200 && pushConfig.payload.data.configured === true, 'Servidor con VAPID configurado');
  expect(pushConfig.payload.data.publicKey?.length > 40, 'Llave pública VAPID disponible para el navegador');
  const pushTestWithoutSubscription = await api('/api/push/test', { method: 'POST', token: adminToken });
  expect(
    pushTestWithoutSubscription.status === 400 && pushTestWithoutSubscription.payload.error.code === 'PUSH_NOT_SUBSCRIBED',
    'Probar push sin dispositivo suscrito devuelve un error claro'
  );
  const badSubscription = await api('/api/push/subscriptions', {
    method: 'POST',
    token: purchaserToken,
    body: { subscription: { endpoint: 'http://inseguro.local/push', keys: { p256dh: 'x', auth: 'y' } } }
  });
  expect(badSubscription.status === 422, 'Suscripción push inválida se rechaza (422)');

  requesterSocket.disconnect();
  purchaserSocket.disconnect();
  adminSocket.disconnect();

  console.log(`\nPrueba de humo completada: ${checks} verificaciones OK.`);
  console.log(`Solicitud de prueba creada: #${request.id} (Entregado a Depto.)`);
}

run().catch((error) => {
  console.error(`\n${error.message}`);
  process.exit(1);
});
