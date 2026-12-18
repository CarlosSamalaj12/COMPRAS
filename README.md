# Compras · Solicitudes internas (PWA)

Sistema web tipo PWA, mobile-first y adaptativo, para gestionar solicitudes de compra entre áreas operativas (Restaurante, Cocina, Camarerías, etc.) y un Área de Compras centralizada. Incluye tiempo real con Socket.io, notificaciones Web Push, administración de áreas/usuarios, reportería y una lista independiente de **Compras del día**.

## Stack elegido

| Capa | Tecnología |
| --- | --- |
| Backend | Node.js ≥ 22.5 (recomendado 24), Express 4, SQLite integrado (`node:sqlite`), JWT + bcryptjs, Zod, Multer, Sharp, Web Push (`web-push`), Socket.io 4 |
| Base de datos | SQLite en archivo local (`backend/data/compras.db`). No requiere servidor de base de datos |
| Archivos | Disco local (`uploads/`) o S3 compatible (`@aws-sdk/client-s3`): AWS S3, Cloudflare R2, MinIO, etc. |
| Frontend | React 18 + Vite 6, React Router 6, Zustand, Socket.io Client, lucide-react, CSS propio mobile-first |
| PWA | Manifest, service worker propio, íconos PNG 192/512/maskable, instalación y Web Push |

La conversión de cualquier imagen (JPG, PNG, WEBP, etc.) a `.webp` se hace en el backend con Sharp.

---

## 1. Árbol de carpetas y archivos

```text
.
├── README.md
├── backend/
│   ├── .env                         # Configuración local (no se versiona)
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   ├── package-lock.json
│   ├── vercel.json
│   ├── uploads/
│   │   └── requests/.gitkeep        # Fotos .webp en almacenamiento local
│   ├── scripts/
│   │   ├── generate-icons.mjs       # Regenera íconos PNG de la PWA
│   │   └── smoke.mjs                # Prueba de humo end-to-end de la API
│   ├── data/                        # Base SQLite local (se crea al arrancar; no se versiona)
│   └── src/
│       ├── app.js                   # Express: middlewares globales, rutas, errores
│       ├── server.js                # HTTP + Socket.io + semilla + cierre ordenado
│       ├── config/
│       │   ├── constants.js         # Roles, estados exactos, eventos Socket.io
│       │   ├── database.js          # Conexión SQLite, esquema e índices
│       │   └── env.js               # Validación de variables de entorno con Zod
│       ├── controllers/
│       │   ├── areaController.js
│       │   ├── authController.js
│       │   ├── dailyShoppingController.js
│       │   ├── pushController.js
│       │   ├── reportController.js
│       │   ├── requestController.js
│       │   └── userController.js
│       ├── middlewares/
│       │   ├── authenticate.js      # Verifica JWT y usuario activo
│       │   ├── authorize.js         # Autorización por rol
│       │   ├── errorHandler.js      # Manejo centralizado de errores
│       │   ├── notFound.js
│       │   ├── rateLimit.js         # Límite de intentos de login
│       │   ├── schemas.js           # Esquemas Zod de entrada
│       │   ├── upload.js            # Multer en memoria, valida imagen y tamaño
│       │   └── validate.js          # Valida params/query/body
│       ├── models/
│       │   ├── areaModel.js
│       │   ├── dailyShoppingModel.js
│       │   ├── pushSubscriptionModel.js
│       │   ├── requestModel.js      # Solicitudes, historial y agregados de reportes
│       │   └── userModel.js
│       ├── routes/
│       │   ├── index.js             # Monta /api/* y /api/health
│       │   ├── areaRoutes.js
│       │   ├── authRoutes.js
│       │   ├── dailyShoppingRoutes.js
│       │   ├── pushRoutes.js
│       │   ├── reportRoutes.js
│       │   ├── requestRoutes.js
│       │   └── userRoutes.js
│       ├── seeds/
│       │   └── index.js             # Semilla idempotente: áreas, admin y encargado
│       ├── services/
│       │   ├── areaService.js
│       │   ├── authService.js
│       │   ├── dailyShoppingService.js
│       │   ├── pushService.js       # Suscripciones, envío y prueba de push
│       │   ├── reportService.js     # Métricas y listados por estado
│       │   ├── requestService.js    # Reglas, transacciones, eventos y push
│       │   ├── socketService.js     # Salas, autenticación y emisión Socket.io
│       │   ├── storageService.js    # Conversión a .webp + driver local/S3
│       │   └── userService.js
│       └── utils/
│           ├── AppError.js
│           ├── asyncHandler.js
│           ├── dates.js
│           ├── http.js
│           ├── tokens.js
│           └── validation.js
└── frontend/
    ├── .env                         # VITE_API_URL (no se versiona)
    ├── .env.example
    ├── .gitignore
    ├── index.html
    ├── package.json
    ├── package-lock.json
    ├── vercel.json                  # Rewrites SPA + cabeceras de sw.js y manifest
    ├── vite.config.js
    ├── public/
    │   ├── manifest.webmanifest
    │   ├── sw.js                    # Caché del shell + push + notificationclick
    │   └── icons/
    │       ├── icon-192.png
    │       ├── icon-512.png
    │       ├── icon-maskable-512.png
    │       └── apple-touch-icon.png
    └── src/
        ├── main.jsx                 # Monta React, registra service worker
        ├── App.jsx                  # Rutas, bootstrap de sesión, toasts
        ├── assets/
        │   └── styles.css           # Diseño minimalista mobile-first/adaptativo
        ├── components/              # Agnósticos al negocio
        │   ├── Button.jsx
        │   ├── ConfirmDialog.jsx
        │   ├── Field.jsx
        │   ├── Input.jsx
        │   ├── Modal.jsx
        │   ├── PageHeader.jsx
        │   ├── Pagination.jsx
        │   ├── Select.jsx
        │   ├── Spinner.jsx
        │   ├── StateViews.jsx       # Loading / Empty / Error
        │   ├── StatusBadge.jsx
        │   ├── Textarea.jsx
        │   └── Toaster.jsx
        ├── features/
        │   ├── auth/{components,hooks,services,types}/
        │   ├── requests/{components,hooks,services,types}/
        │   ├── admin/{components,hooks,services,types}/
        │   ├── dailyShopping/{components,hooks,services,types}/
        │   ├── reports/{components,hooks,services,types}/
        │   └── notifications/{components,hooks,services,types}/
        ├── hooks/
        │   ├── useSocket.jsx        # SocketProvider, useRealtime() y estado de conexión
        │   └── useAsyncResource.js  # loading | success | error + refresh silencioso
        ├── layouts/
        │   └── AppLayout.jsx        # Sidebar en escritorio, bottom nav en móvil
        ├── pages/
        │   ├── LoginPage.jsx
        │   ├── RequestsPage.jsx
        │   ├── DailyShoppingPage.jsx
        │   ├── ReportsPage.jsx
        │   ├── AdminPage.jsx
        │   └── ProfilePage.jsx
        ├── routes/
        │   └── ProtectedRoute.jsx   # ProtectedRoute + RoleRoute
        ├── services/
        │   ├── httpClient.js        # Cliente HTTP central, ApiError, manejo 401/403
        │   ├── socketClient.js      # Conexión Socket.io con JWT
        │   ├── catalogService.js    # Catálogo de áreas
        │   └── pwaService.js        # Registro del service worker y detección iOS/standalone
        ├── store/
        │   ├── authStore.js
        │   ├── pwaStore.js
        │   ├── socketStore.js
        │   └── toastStore.js
        └── utils/
            ├── constants.js         # Roles, estados, eventos, tonos visuales
            └── format.js            # Fechas, URLs de fotos, textos, iniciales
```

Dentro de cada `features/<feature>/` hay:

- `components/`: UI propia del módulo.
- `hooks/`: estado y efectos del módulo (`useRequests`, `useDailyShopping`, `useReportSummary`, `usePushNotifications`, etc.).
- `services/`: llamadas HTTP del módulo.
- `types/`: typedefs JSDoc del dominio.

---

## 2. Flujo de capas

### Backend

```text
routes → middlewares → controllers → services → models → SQLite
```

1. **`routes/`** solo declara método HTTP, ruta, middlewares y controlador. No contiene lógica de negocio.
2. **`middlewares/`** autentica con JWT, autoriza por rol, valida con Zod, recibe la fotografía con Multer y centraliza errores.
3. **`controllers/`** leen `req.validated`, `req.user` y `req.file`; delegan al servicio y responden con el formato consistente:
   - Éxito: `{ success: true, data, message? }`
   - Error: `{ success: false, error: { code, message, details? } }`
4. **`services/`** aplican las reglas de negocio: validan destinatario, convierten la foto a `.webp`, guardan en el storage elegido, registran historial, emiten eventos Socket.io, despachan Web Push y calculan reportes.
5. **`models/`** solo contienen consultas SQL y mapeo de filas. No conocen HTTP ni Socket.io.
6. **`config/` y `utils/`** centralizan entorno, constantes, conexión, tokens y helpers puros.

`app.js` construye la app Express (sin escuchar puerto). `server.js` crea el servidor HTTP, monta Socket.io, ejecuta la semilla y escucha. Esto permite importar `app.js` en pruebas o en un entorno serverless.

### Frontend

```text
pages → layouts + features/<modulo>/components → hooks → services → httpClient
                                      store (Zustand) ↔ SocketProvider (tiempo real)
```

- `pages/` solo compone layout, componentes y hooks de uno o más módulos.
- `features/` encapsula cada dominio (auth, requests, admin, dailyShopping, reports, notifications).
- `httpClient.js` agrega el JWT, interpreta errores del backend y, ante un `401` con sesión activa, limpia la sesión y redirige al login. Los `403` llegan como mensajes claros.
- `useAsyncResource` expone estados explícitos `loading`, `success`, `error` y permite `refresh()` silencioso para eventos de Socket.io.
- `SocketProvider` abre una sola conexión autenticada por sesión. Las pantallas se suscriben con `useRealtime([eventos], callback)`.

---

## 3. Puesta en marcha

Requisitos: **Node.js ≥ 22.5** (recomendado 24). El proyecto ya incluye `.env` locales funcionales; si partes de una copia limpia, crea los `.env` desde los `.env.example`.

### Todo junto (recomendado)

Desde la raíz del proyecto:

```bash
npm install
npm run install:all   # solo la primera vez: instala backend y frontend
npm run dev:all       # semilla + backend (4000) + frontend (5173)
```

`dev:all` ejecuta la semilla (es idempotente) y luego levanta ambos servidores con salida etiquetada `[backend]` y `[frontend]`. `Ctrl+C` detiene los dos.

### Backend (por separado)

```bash
cd backend
npm install

# Solo si no existe backend/.env:
cp .env.example .env
# Genera un JWT_SECRET largo y las llaves VAPID:
npx web-push generate-vapid-keys
# Pega JWT_SECRET, VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en backend/.env

npm run seed     # Crea áreas base, admin y encargado de compras (idempotente)
npm run dev      # http://localhost:4000  (o: npm start)
```

### Frontend (por separado)

```bash
cd frontend
npm install
cp .env.example .env    # VITE_API_URL=http://localhost:4000
npm run dev             # http://localhost:5173
```

Compilación de producción:

```bash
npm run build
npm run preview         # http://localhost:4173
```

Para probar `preview` u otro origen, agrega ese origen a `CORS_ORIGINS` en `backend/.env` (por ejemplo `http://localhost:5173,http://localhost:4173`).

### Credenciales de la semilla

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@compras.local` | `Admin1234!` |
| Encargado de Compras | `compras@compras.local` | `Compras1234!` |

Cámbialas en producción mediante las variables `SEED_*` o desde Administración. La semilla no sobrescribe usuarios existentes.

### Crear un usuario solicitante

1. Entra como administrador.
2. Ve a **Administración → Usuarios → Nuevo usuario**.
3. Elige rol **Solicitante**, un área operativa (Restaurante, Cocina, Camarerías, etc.) y una contraseña.

La prueba de humo (`npm run smoke`) crea/actualiza automáticamente el solicitante de prueba `restaurante@compras.local` / `Restaurante123!` en el área Restaurante.

---

## 4. Funcionalidad incluida

### Roles y acceso

- `admin`: administra áreas y usuarios; puede ver solicitudes, compras del día y reportes.
- `compras`: bandeja de solicitudes, cambio de estado, compras del día y reportes.
- `solicitante`: crea solicitudes y consulta el estado de las solicitudes de su área.

### Solicitudes de compra

Campos del formulario: área de uso, destinatario (“¿A quién hacerle el pedido?”), fecha, **listado de productos** (cada uno con cantidad y descripción; puedes agregar varios), **fotografías** (una o varias, hasta 6; se convierten a `.webp`), contacto del proveedor, datos del proveedor y observaciones. Cada tarjeta muestra la solicitud como un listado de compras con sus fotos.

- El destinatario se carga dinámicamente desde los usuarios activos con rol `compras` o `admin` que pertenecen a un área marcada como **destino de pedidos**.
- El solicitante solo ve las solicitudes de su área.
- Compras y Admin ven todas y cambian el estado con un clic en botones siempre visibles.
- Cada cambio guarda historial y emite `request:updated` y `report:updated`.

Estados exactos soportados (valores textuales usados en base de datos, API y UI):

1. `En Bodega`
2. `No Procesado`
3. `Entrega parcial`
4. `Se Cancelo el pedido`
5. `No Autorizado`
6. `En Transito`
7. `En cotización`
8. `Entregado a Depto.`

### Reportería

`GET /api/reports/summary` acepta `from`, `to`, `areaId` y `status`. Devuelve métricas (total, procesadas/autorizadas, pendientes, entregadas, canceladas, no autorizadas, etc.), desglose por los 8 estados, por área, tendencia por día y listado filtrado. La UI se actualiza con eventos Socket.io.

### Compras del día

Lista independiente por fecha para el equipo de Compras. Cualquier usuario `compras` o `admin` puede agregar compras puntuales (solo para hoy o fechas futuras), marcar “ya se compró” con un toque, cancelar/reactivar una compra y editar sus datos. Las compras no se eliminan: el `DELETE` responde `403` y la UI no ofrece borrar. Las fechas pasadas son solo de consulta (no se pueden agregar, editar, completar ni cancelar). Todo se sincroniza con el evento `daily:changed`.

### Administración

- Áreas: crear, editar, activar/desactivar y eliminar; marcar un área como **destino de pedidos**.
- Usuarios: crear, editar, activar/desactivar y eliminar; asignar rol, área y contraseña. Protecciones: no se puede eliminar/desactivar a uno mismo, no se puede dejar el sistema sin administrador activo y un encargado de compras debe pertenecer a un área de destino.

---

## 5. API principal

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Público | Inicio de sesión |
| GET | `/api/auth/me` | Autenticado | Sesión actual |
| GET | `/api/areas` | Autenticado | Áreas activas (`includeInactive=true` solo admin) |
| POST/PATCH/DELETE | `/api/areas`, `/api/areas/:id` | Admin | CRUD de áreas |
| GET/POST/PATCH/DELETE | `/api/users`, `/api/users/:id` | Admin | CRUD de usuarios |
| GET | `/api/requests/assignees` | Autenticado | Encargados activos de Compras |
| GET | `/api/requests` | Autenticado | Bandeja/listado con filtros, conteos y paginación |
| POST | `/api/requests` | Autenticado | Crear solicitud (`multipart/form-data`: `items` como JSON `[{quantity, description}]` y 1 a 6 archivos en `photos`) |
| GET | `/api/requests/:id` | Dueño del área / Compras / Admin | Detalle |
| GET | `/api/requests/:id/history` | Dueño del área / Compras / Admin | Historial de estados |
| PATCH | `/api/requests/:id/status` | Compras / Admin | Cambiar estado |
| GET | `/api/reports/summary` | Compras / Admin | Reportería |
| GET/POST | `/api/daily-shopping` | Compras / Admin | Listar por fecha / agregar |
| PATCH | `/api/daily-shopping/:id` | Compras / Admin | Editar, completar o cancelar (solo hoy o fechas futuras) |
| DELETE | `/api/daily-shopping/:id` | Compras / Admin | Bloqueado: las compras no se eliminan (`403`) |
| GET | `/api/push/public-key` | Autenticado | Llave pública VAPID y si está configurado |
| POST/DELETE | `/api/push/subscriptions` | Autenticado | Suscribir/quitar dispositivo |
| POST | `/api/push/test` | Autenticado | Enviar notificación de prueba al usuario |
| GET | `/api/health` | Público | Estado del API |

Eventos Socket.io emitidos por el servidor: `request:created`, `request:updated`, `report:updated`, `daily:changed`.

---

## 6. PWA, Web Push y almacenamiento

### Instalación

- `manifest.webmanifest`: nombre, colores, `display: standalone`, íconos de 192/512 y maskable, accesos directos a “Nueva solicitud” y “Compras del día”.
- `sw.js`: caché del shell (navegación con red primero y respaldo sin conexión), caché de recursos estáticos, `push` y `notificationclick`.
- El botón **Instalar** aparece en el banner superior (Chromium/Android) y en **Perfil → Instalar aplicación**. En iPhone/iPad se muestran los pasos de Safari (Compartir → Añadir a pantalla de inicio).
- La PWA requiere un contexto seguro: `localhost` o HTTPS. Para probar desde un celular en la red local necesitas HTTPS (por ejemplo, un túnel o despliegue con TLS).

### Notificaciones push

1. Abre **Perfil** en el dispositivo.
2. Pulsa **Activar notificaciones** y concede el permiso.
3. Pulsa **Probar notificación push**.
4. Usa **Desactivar en este dispositivo** para darlo de baja.

Detalles:

- Cada suscripción se guarda por usuario y dispositivo (`push_subscriptions`), con `endpoint`, `p256dh` y `auth`. Un usuario puede tener varios dispositivos.
- Se envían avisos al crear una solicitud (al encargado y al equipo de Compras, excepto a quien la creó) y al cambiar el estado (al solicitante).
- Las suscripciones expiradas (`410`, o `404` en suscripciones con más de 60 s) se eliminan automáticamente. Un `404` inmediato tras suscribirse se conserva para permitir reintentar la prueba mientras el servicio push propaga la suscripción.
- **iOS/iPadOS**: requiere instalar la PWA en la pantalla de inicio y abrirla desde ese ícono. La tarjeta de Perfil muestra los pasos.
- **Android**: funciona en Chrome/Edge con la PWA instalada o desde el navegador en contexto seguro.
- El modo incógnito no permite Push API; la UI lo informa con un mensaje claro.

### Imágenes y storage

- Multer recibe la imagen en memoria (máximo `MAX_UPLOAD_MB`, por defecto 8 MB).
- Sharp corrige orientación, redimensiona a un máximo de 1600 px y convierte a `.webp` calidad 82.
- `STORAGE_DRIVER=local`: guarda en `backend/uploads/requests/` y sirve `/uploads/...`.
- `STORAGE_DRIVER=s3`: sube a S3/R2/MinIO con `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_PUBLIC_BASE_URL`, `S3_FORCE_PATH_STYLE`.

### Nota sobre Vercel y entornos efímeros

Se incluyen `vercel.json` en backend y frontend. Sin embargo:

- **Socket.io en tiempo real necesita un proceso Node persistente.** No funciona en funciones serverless de Vercel.
- SQLite y `uploads/` locales tampoco persisten en serverless.

Para producción se recomienda: frontend en Vercel/Netlify, backend en un servicio con proceso persistente y disco (Render, Railway, Fly.io, VPS) y `STORAGE_DRIVER=s3` si el disco es efímero. Si se necesita todo en Vercel, habría que cambiar la capa de modelos a PostgreSQL/MongoDB y el almacenamiento a S3; la arquitectura por capas ya está separada para hacerlo.

---

## 7. Pruebas y verificación

### Prueba de humo del backend

Con el backend levantado (`npm start`):

```bash
cd backend
npm run smoke
```

Comprueba 68 aspectos: login y permisos, CRUD de áreas/usuarios, carga de una imagen JPEG que termina como `.webp`, eventos `request:created` / `request:updated`, los 8 estados, historial, reportería y `report:updated`, compras del día y `daily:changed`, configuración VAPID y validaciones de suscripción push.

### Verificación realizada en este entorno

- `npm run build` del frontend: correcto.
- `npm run smoke`: **68 verificaciones OK** (backend contra base temporal).
- Revisión de interfaz en Chrome real (Playwright, móvil 390×844 y escritorio 1440×900): login, bandeja de Compras, cambio de estado con un clic, reportería, compras del día (agregar, completar, cancelar, editar), Administración (listar, crear y eliminar área), vista del solicitante, formulario con selector dinámico de encargados y perfil.
- PWA: `Page.getInstallabilityErrors` de Chrome sin errores en contexto persistente (fuera de incógnito).
- Web Push: suscripción real creada desde Chrome, envío mediante `POST /api/push/test` respondido con éxito por el servicio push (FCM) y confirmación visible en la UI. **No se probó la recepción visual de la notificación en un iPhone/Android físico**; conviene validarlo en campo con el botón “Probar notificación push”.

---

## 8. Seguridad y buenas prácticas

- Contraseñas con bcrypt; JWT firmado con expiración configurable.
- Middleware de autenticación que consulta al usuario actual (un usuario desactivado pierde acceso aunque su token no haya expirado).
- Autorización por rol y por área en servicios y rutas.
- Validación de todas las entradas con Zod y límite de intentos de login en producción.
- Helmet, CORS restringido por `CORS_ORIGINS`, límite de tamaño de JSON y de fotos.
- Consultas SQL parametrizadas; no se concatenan valores del usuario.
- No se versionan `.env`, `data/` ni fotos subidas.
- Para producción: cambia `JWT_SECRET`, las llaves VAPID, las contraseñas de la semilla y sirve todo por HTTPS.
