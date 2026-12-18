# Funcionalidad del sistema de compras

Documento descriptivo del funcionamiento actual de la aplicación de **Solicitudes de compra** (PWA interna para áreas operativas y el equipo de Compras).

---

## 1. Qué hace el sistema

El sistema permite que las áreas operativas (Restaurante, Cocina, Camarerías, etc.) envíen **solicitudes de compra** al equipo de Compras. Cada solicitud contiene un **listado de varios productos** y **varias fotografías**. Compras revisa las solicitudes, cambia su estado y consulta reportes.

Además incluye una lista independiente llamada **Compras del día**, para anotar compras puntuales, y una sección de **Administración** para gestionar áreas y usuarios.

Todo funciona en tiempo real: cuando alguien crea una solicitud, cambia un estado, agrega o modifica una compra del día, el resto de usuarios conectados lo ve sin recargar la página.

---

## 2. Roles y permisos

| Rol | Nombre en la interfaz | Qué puede hacer |
| --- | --- | --- |
| `solicitante` | Solicitante | Crear solicitudes para su área y ver solo las solicitudes de su área. |
| `compras` | Compras | Ver todas las solicitudes, cambiar estados, usar Compras del día y ver reportes. |
| `admin` | Administrador | Todo lo de Compras, más la administración de áreas y usuarios. También puede crear solicitudes. |

Reglas generales:

- Un usuario `solicitante` debe pertenecer a un área activa para poder crear solicitudes.
- Un usuario `compras` debe pertenecer a un área marcada como **destino de pedidos** (por ejemplo, el área "Compras").
- Un administrador puede existir sin área asignada.
- Solo Compras y Admin pueden cambiar el estado de una solicitud.
- Un solicitante nunca ve solicitudes de otra área.
- Si un usuario es desactivado, pierde el acceso aunque su sesión aún no haya expirado.

---

## 3. Pantallas y navegación

La aplicación tiene navegación lateral en escritorio y barra inferior en móvil. Las opciones visibles dependen del rol:

| Pantalla | Ruta | Quién la ve |
| --- | --- | --- |
| Iniciar sesión | `/login` | Público |
| Solicitudes | `/requests` | Todos los usuarios autenticados |
| Compras del día | `/daily-shopping` | Compras y Admin |
| Reportes | `/reports` | Compras y Admin |
| Administración | `/admin` | Admin |
| Mi perfil | `/profile` | Todos |

En la barra superior se muestra el estado de la conexión en tiempo real y el acceso al perfil.

---

## 4. Solicitudes de compra

### 4.1 Crear una nueva solicitud

El botón **Nueva solicitud** abre un formulario con:

- **Área de uso**: para un solicitante se toma de su usuario. Un administrador puede elegirla.
- **Destinatario ("¿A quién hacerle el pedido?")**: lista dinámica de encargados activos con rol Compras o Admin que pertenecen a un área de destino de pedidos.
- **Fecha de la solicitud**: fecha en formato `YYYY-MM-DD`.
- **Listado de productos**: entre **1 y 30 productos**. Cada producto tiene:
  - Cantidad: número entero mayor que cero (máximo 1,000,000).
  - Descripción: texto de 2 a 200 caracteres.
  - Se pueden agregar y quitar filas; los errores se muestran por fila.
- **Fotografías**: entre **1 y 6 imágenes**. Se pueden seleccionar varias a la vez, ver miniaturas y quitar las que no se quieran. Cada imagen debe pesar menos de 8 MB (configurable con `MAX_UPLOAD_MB`).
- **Contacto del proveedor** (opcional, máximo 120 caracteres).
- **Datos del proveedor** (opcional, máximo 300 caracteres).
- **Observaciones** (opcional, máximo 500 caracteres).

Al guardar:

1. El backend valida todos los datos.
2. Convierte cada fotografía a formato `.webp` y la guarda.
3. Crea la solicitud en una transacción: primero la solicitud y luego sus productos y fotos.
4. Asigna el estado inicial **`No Procesado`**.
5. Registra en el historial la entrada "Solicitud creada".
6. Emite eventos en tiempo real y envía notificaciones push al encargado y al equipo de Compras (excepto a quien creó la solicitud).

Los campos antiguos de la solicitud (`quantity`, `description`, `photo_url`) se conservan como resumen: guardan el primer producto y la primera foto. Esto mantiene compatibilidad con datos anteriores.

### 4.2 Cómo se ve una solicitud

Cada solicitud se muestra como una tarjeta con:

- Número de solicitud y estado actual.
- Título **"Listado de compras"** con el número de productos.
- Lista de productos: cada uno con `cantidad × descripción`.
- Galería de miniaturas de las fotografías; al tocar una se abre en tamaño completo.
- Área, solicitante (visible para Compras y Admin), destinatario y fecha.
- Sección plegable **"Más detalle"** con contacto del proveedor, datos del proveedor, observaciones y última actualización.
- Para Compras y Admin: botones de cambio de estado siempre visibles.

Si una solicitud antigua no tiene productos o fotos en las tablas nuevas, la interfaz usa los datos antiguos como respaldo.

### 4.3 Estados de una solicitud

Estos son los 8 estados exactos que se guardan en base de datos, API e interfaz:

1. `En Bodega`
2. `No Procesado`
3. `Entrega parcial`
4. `Se Cancelo el pedido`
5. `No Autorizado`
6. `En Transito`
7. `En cotización`
8. `Entregado a Depto.`

El estado inicial siempre es **`No Procesado`**.

Compras o Admin cambian el estado con un clic. Cada cambio:

- Actualiza la solicitud en la base de datos.
- Guarda una entrada en el historial con estado anterior, estado nuevo, usuario, fecha y nota opcional.
- Emite el evento `request:updated` para todos.
- Emite `report:updated` para actualizar reportería.
- Envía una notificación push al solicitante que creó la solicitud (si no es la misma persona que cambió el estado).

Si se elige el mismo estado que ya tiene la solicitud, no se registra ningún cambio.

### 4.4 Búsqueda, filtros y visibilidad

- **Búsqueda**: por producto del listado, área, proveedor, descripción y otros textos de la solicitud.
- **Filtro por estado**: muestra los 8 estados con conteo de solicitudes.
- **Paginación**: 12 solicitudes por página por defecto (máximo 50).
- **Visibilidad**:
  - Solicitante: solo solicitudes de su área.
  - Compras y Admin: todas las solicitudes.

### 4.5 Listado por estado y productos

La búsqueda incluye los productos de la tabla `request_items`, no solo el resumen antiguo. Una solicitud puede encontrarse por cualquiera de sus productos y se devuelve con su listado completo.

---

## 5. Compras del día

Es una lista independiente por fecha, disponible solo para Compras y Admin. Sirve para anotar compras puntuales o pendientes del día.

### 5.1 Elegir la fecha

- La pantalla abre en la fecha de hoy.
- Hay botones para ir al día anterior y siguiente, un selector de fecha y un botón **Hoy** cuando se está viendo otra fecha.
- Si la fecha elegida es anterior a hoy, la lista queda en **solo consulta**. Se muestra el aviso: *"Fecha pasada: solo consulta. Solo puedes agregar o editar compras de hoy o de fechas futuras."*

### 5.2 Agregar una compra

Solo se permite agregar compras para **hoy o fechas futuras**. El formulario aparece cuando la fecha no es pasada.

Campos:

- **¿Qué se necesita comprar?**: obligatorio, máximo 160 caracteres.
- **Cantidad**: opcional, máximo 40 caracteres (por ejemplo "2 bolsas").
- **Nota**: opcional, máximo 300 caracteres.

Si se intenta crear una compra con fecha pasada, el backend responde con error `400` (`DAILY_DATE_PAST`).

### 5.3 Estados de una compra del día

Cada compra tiene uno de tres estados visuales:

| Estado | Cómo se muestra | Significado |
| --- | --- | --- |
| Pendiente | Etiqueta ámbar "Pendiente" | Aún no se compra. |
| Comprada | Etiqueta verde "Comprada" y título tachado | Ya se compró. Registra quién y cuándo. |
| Cancelada | Etiqueta roja "Cancelada" y título tachado | Ya no se necesita. Registra quién y cuándo. |

**Comprada** y **Cancelada** son excluyentes: al marcar una compra como comprada se quita el estado de cancelada, y al cancelarla se quita el check de comprada.

### 5.4 Acciones disponibles

En compras de **hoy o fechas futuras**:

- **Completar / desmarcar**: el círculo a la izquierda marca "ya se compró". Al tocarlo de nuevo vuelve a pendiente. Se actualiza de inmediato en pantalla (cambio optimista).
- **Cancelar compra**: pide confirmación y marca la compra como cancelada. No la elimina. Confirmación: *"¿Marcar “X” como cancelada? No se eliminará de la lista y podrás reactivarla después."*
- **Reactivar**: aparece en compras canceladas. Las devuelve a pendiente.
- **Editar**: abre un formulario con título, cantidad y nota. Una compra cancelada también se puede editar.

Restricciones importantes:

- **No existe la opción de eliminar** compras del día. La interfaz no muestra botón de borrar. El backend bloquea la ruta `DELETE` con estado `403` y código `DAILY_DELETE_FORBIDDEN`, con el mensaje: *"Las compras del día no se pueden eliminar; si ya no se necesitan, márcalas como canceladas."*
- En una compra **cancelada**, el círculo de "comprada" queda deshabilitado hasta reactivarla.
- En fechas **pasadas** no se pueden modificar, completar, cancelar, reactivar, editar ni agregar compras. El backend responde `403` (`DAILY_PAST_READONLY`) si se intenta actualizar una compra de fecha pasada o moverla a una fecha pasada.
- Tampoco se puede mover una compra de hoy o futura a una fecha pasada.

### 5.5 Resumen y avance

En la parte superior se muestra:

- Contador de **pendientes**.
- Contador de **compradas**.
- Contador de **canceladas** (solo aparece si hay al menos una).
- Tarjeta de progreso con cuántas compras se completaron sobre el total y el porcentaje.

### 5.6 Tiempo real

Cada alta, edición, completado, cancelación o reactivación emite el evento `daily:changed`. Los demás usuarios de Compras y Admin recargan la lista de su fecha actual sin intervención manual.

Los usuarios con rol `solicitante` no tienen acceso a esta sección ni a su API (`403`).

---

## 6. Reportería

Disponible para Compras y Admin en `/reports`.

Filtros:

- Fecha desde y hasta.
- Área.
- Estado.

El backend devuelve:

- **Métricas generales**: total, procesadas, pendientes (`No Procesado`), en cotización, en tránsito, en bodega, entrega parcial, entregadas, canceladas y no autorizadas.
- **Desglose por estado**: siempre incluye los 8 estados, incluso con valor 0.
- **Desglose por área**.
- **Tendencia por día**.
- **Listado filtrado** de solicitudes (hasta 200).
- Fecha y hora de generación del reporte.

Los estados considerados "procesadas" son: `En cotización`, `En Transito`, `En Bodega`, `Entrega parcial` y `Entregado a Depto.`.

La reportería se actualiza automáticamente con el evento `report:updated` cuando cambia el estado de una solicitud o se crea una nueva.

---

## 7. Administración

Solo para el rol Admin.

### 7.1 Áreas

- Crear, editar, activar/desactivar y eliminar áreas.
- Nombre único (sin distinguir mayúsculas).
- Marcar un área como **destino de pedidos** (`isPurchasing`). Solo los usuarios de esas áreas pueden ser encargados de Compras.
- Las áreas inactivas no se pueden usar para crear solicitudes ni asignar usuarios.

### 7.2 Usuarios

- Crear, editar, activar/desactivar y eliminar usuarios.
- Campos: nombre, correo único, contraseña (mínimo 8 caracteres), rol, área y estado activo.
- Protecciones:
  - Un admin no puede cambiar su propio rol ni desactivarse.
  - Un admin no puede eliminarse a sí mismo.
  - Debe existir siempre al menos un administrador activo.
  - Un encargado de Compras debe pertenecer a un área de destino de pedidos.
  - Todo usuario que no sea admin debe tener un área activa asignada.

---

## 8. Tiempo real (Socket.io)

La conexión se autentica con el token de sesión. El servidor emite estos eventos:

| Evento | Cuándo se emite | Quién lo recibe |
| --- | --- | --- |
| `request:created` | Se crea una solicitud | El área solicitante y el equipo de Compras |
| `request:updated` | Cambia el estado de una solicitud | El área solicitante y el equipo de Compras |
| `report:updated` | Se crea una solicitud o cambia un estado | Compras y Admin |
| `daily:changed` | Se agrega, edita, completa, cancela o reactiva una compra del día | Compras y Admin |

La interfaz muestra si la conexión está en línea, conectando o sin conexión.

---

## 9. PWA y notificaciones push

### 9.1 PWA

- Instalable en Android/Chrome y en iPhone/iPad desde Safari.
- Manifest con íconos de 192, 512 y maskable.
- Service worker con caché del shell, estrategia de red primero para navegación y respaldo sin conexión.
- El botón **Instalar** aparece en la app (según el navegador) y en **Perfil → Instalar aplicación**.
- En iOS se muestran los pasos de instalación.

### 9.2 Notificaciones push

- Se activan desde **Mi perfil → Activar notificaciones**.
- Cada dispositivo se guarda como una suscripción independiente del usuario.
- Se envían avisos:
  - Al crear una solicitud: al encargado y al equipo de Compras (excepto a quien la creó).
  - Al cambiar el estado: al solicitante que creó la solicitud.
- En el cuerpo de la notificación se muestra el primer producto y, si hay más, "y N productos más".
- Las suscripciones expiradas se eliminan automáticamente.
- **Probar notificación push** envía una notificación de prueba al usuario actual; si no tiene dispositivos suscritos, devuelve un error claro.
- En iOS, las notificaciones push requieren instalar la PWA y abrirla desde el ícono.

---

## 10. Fotografías y almacenamiento

- Las fotografías llegan al backend por `multipart/form-data` en el campo `photos`.
- Multer las recibe en memoria, acepta solo imágenes y aplica los límites de cantidad (6) y tamaño (8 MB por archivo).
- Sharp corrige la orientación, redimensiona a un máximo de 1600 px por lado sin agrandar la imagen y convierte a `.webp` con calidad 82.
- El nombre del archivo es único (`marca-de-tiempo-UUID.webp`).
- Almacenamiento configurable:
  - `STORAGE_DRIVER=local`: guarda en `backend/uploads/requests/` y sirve las imágenes desde `/uploads/...`.
  - `STORAGE_DRIVER=s3`: sube a S3 compatible (AWS S3, Cloudflare R2, MinIO, etc.) con `S3_PUBLIC_BASE_URL` o la URL del bucket.

---

## 11. Base de datos y persistencia

Se usa SQLite local con `node:sqlite` en `backend/data/compras.db`. No requiere servidor de base de datos.

Tablas principales:

- `areas`: áreas operativas y áreas de compras.
- `users`: usuarios con rol, área, estado y contraseña cifrada con bcrypt.
- `requests`: solicitud, con resumen del primer producto y primera foto, más estado, fechas y datos de proveedor.
- `request_items`: productos de cada solicitud (posición, cantidad, descripción).
- `request_photos`: fotos de cada solicitud (posición, URL).
- `request_status_history`: historial de cambios de estado.
- `push_subscriptions`: suscripciones push por usuario y dispositivo.
- `daily_shopping_items`: compras del día, con campos de compra y cancelación.

La tabla `daily_shopping_items` tiene migraciones automáticas al arrancar: si faltan las columnas `cancelled`, `cancelled_at`, `cancelled_by_id` y `cancelled_by_name`, se agregan sin borrar datos existentes.

---

## 12. API principal

Formato de respuesta:

- Éxito: `{ "success": true, "data": ..., "message"?: ... }`
- Error: `{ "success": false, "error": { "code": ..., "message": ..., "details"?: ... } }`

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Público | Iniciar sesión |
| GET | `/api/auth/me` | Autenticado | Sesión actual |
| GET | `/api/areas` | Autenticado | Listar áreas activas (`includeInactive=true` solo admin) |
| POST / PATCH / DELETE | `/api/areas`, `/api/areas/:id` | Admin | Gestionar áreas |
| GET / POST / PATCH / DELETE | `/api/users`, `/api/users/:id` | Admin | Gestionar usuarios |
| GET | `/api/requests/assignees` | Autenticado | Encargados activos de Compras |
| GET | `/api/requests` | Autenticado | Listar solicitudes con filtros, conteos y paginación |
| POST | `/api/requests` | Autenticado | Crear solicitud (`multipart/form-data`: `items` como JSON y 1 a 6 archivos en `photos`) |
| GET | `/api/requests/:id` | Solicitante de la misma área, Compras o Admin | Ver detalle |
| GET | `/api/requests/:id/history` | Solicitante de la misma área, Compras o Admin | Ver historial |
| PATCH | `/api/requests/:id/status` | Compras / Admin | Cambiar estado |
| GET | `/api/reports/summary` | Compras / Admin | Reporte con filtros |
| GET | `/api/daily-shopping` | Compras / Admin | Listar compras por fecha (`?date=YYYY-MM-DD`) |
| POST | `/api/daily-shopping` | Compras / Admin | Agregar compra (hoy o futuro) |
| PATCH | `/api/daily-shopping/:id` | Compras / Admin | Editar, completar/descompletar, cancelar/reactivar (solo hoy o futuro) |
| DELETE | `/api/daily-shopping/:id` | Compras / Admin | Bloqueado: responde `403` (`DAILY_DELETE_FORBIDDEN`) |
| GET | `/api/push/public-key` | Autenticado | Llave pública VAPID y si está configurado |
| POST / DELETE | `/api/push/subscriptions` | Autenticado | Suscribir o quitar dispositivo |
| POST | `/api/push/test` | Autenticado | Enviar notificación de prueba |
| GET | `/api/health` | Público | Estado de la API |

Ejemplo del cuerpo de `PATCH /api/daily-shopping/:id`:

```json
{ "completed": true }
```

```json
{ "cancelled": true }
```

```json
{ "title": "Hielo para barra", "quantity": "3 bolsas", "notes": "Proveedor de siempre" }
```

Errores relevantes de Compras del día:

| Código HTTP | Código | Cuándo |
| --- | --- | --- |
| 400 | `DAILY_DATE_PAST` | Crear una compra con fecha pasada |
| 403 | `DAILY_PAST_READONLY` | Editar, completar, cancelar o reactivar una compra de fecha pasada |
| 403 | `DAILY_DELETE_FORBIDDEN` | Intentar eliminar una compra del día |
| 404 | `NOT_FOUND` | La compra no existe |

---

## 13. Arquitectura por capas

### Backend

```text
routes → middlewares → controllers → services → models → SQLite
```

- `routes/`: declara rutas, middlewares y controlador.
- `middlewares/`: autenticación JWT, autorización por rol, validación con Zod, carga de imágenes con Multer y manejo centralizado de errores.
- `controllers/`: leen los datos validados y delegan en los servicios.
- `services/`: reglas de negocio, almacenamiento, historial, Socket.io, Web Push y reportes.
- `models/`: consultas SQL y mapeo de filas.
- `config/` y `utils/`: entorno, constantes, conexión, fechas, tokens y errores.

### Frontend

```text
pages → layouts + features/<módulo>/components → hooks → services → httpClient
                              store (Zustand) ↔ SocketProvider
```

- `pages/`: componen la pantalla.
- `features/`: componentes, hooks, servicios y tipos por dominio (`requests`, `dailyShopping`, `reports`, `admin`, `notifications`, `auth`).
- `httpClient.js`: agrega el token, interpreta errores y maneja sesiones expiradas.
- `SocketProvider`: mantiene una conexión autenticada y expone `useRealtime`.

---

## 14. Validaciones y reglas resumidas

- Solicitud: mínimo 1 producto y máximo 30; mínimo 1 foto y máximo 6; cada foto menor a 8 MB; destinatario activo de Compras.
- Compras del día: solo hoy o fechas futuras para crear y modificar; no se eliminan; fechas pasadas solo lectura; comprada y cancelada excluyentes.
- Login con límite de intentos en producción.
- Contraseñas con bcrypt.
- Consultas SQL parametrizadas.
- CORS restringido a los orígenes configurados.
- Helmet y límite de tamaño para JSON y fotos.

---

## 15. Arranque local

Desde la raíz del proyecto:

```bash
npm install
npm run install:all
npm run dev:all
```

`dev:all` ejecuta la semilla (idempotente) y levanta el backend en `http://localhost:4000` y el frontend en `http://localhost:5173`.

Credenciales de la semilla:

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@compras.local` | `Admin1234!` |
| Compras | `compras@compras.local` | `Compras1234!` |

---

## 16. Notas y limitaciones conocidas

- Socket.io, SQLite y `uploads/` locales necesitan un proceso Node persistente y disco. No funcionan tal cual en funciones serverless de Vercel.
- Para producción se recomienda alojar el frontend en un servicio estático y el backend en un servicio con proceso persistente, usando `STORAGE_DRIVER=s3` si el disco es efímero.
- No se debe reiniciar la base local sin respaldo: contiene datos reales de usuarios, solicitudes y suscripciones push.
- La recepción visual de notificaciones push en un iPhone o Android físico debe validarse en campo con el botón "Probar notificación push".
