import { useCallback } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart2,
  CalendarClock,
  CircleUserRound,
  ClipboardCheck,
  ClipboardList,
  LogOut,
  Settings2,
  ShoppingBag,
  Wifi,
  WifiOff
} from 'lucide-react';
import { Spinner } from '../components/Spinner.jsx';
import { BiometricPromptBanner } from '../features/auth/components/BiometricPromptBanner.jsx';
import { InstallBanner } from '../features/notifications/components/InstallBanner.jsx';
import { useTodaySummary } from '../features/requests/hooks/useTodaySummary.js';
import { SocketProvider, useRealtime, useSocketStatus } from '../hooks/useSocket.jsx';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import {
  APPROVAL_STATUS,
  isPurchasingRole,
  RECEIPT_STATUS,
  ROLES,
  SOCKET_EVENTS
} from '../utils/constants.js';
import { initials } from '../utils/format.js';

const STAFF_ROLES = [ROLES.COMPRAS, ROLES.ADMIN, ROLES.AUTORIZADOR];
const ADMIN_ROLES = [ROLES.ADMIN, ROLES.AUTORIZADOR];

const NAV_ITEMS = [
  { to: '/today', label: 'Hoy', short: 'Hoy', icon: CalendarClock, roles: STAFF_ROLES },
  { to: '/requests', label: 'Solicitudes', short: 'Solicitudes', icon: ClipboardList, roles: null },
  {
    to: '/daily-shopping',
    label: 'Compras del día',
    short: 'Del día',
    icon: ShoppingBag,
    roles: STAFF_ROLES
  },
  { to: '/reports', label: 'Reportes', short: 'Reportes', icon: BarChart2, roles: STAFF_ROLES },
  { to: '/admin', label: 'Administración', short: 'Admin', icon: Settings2, roles: ADMIN_ROLES },
  { to: '/profile', label: 'Mi perfil', short: 'Perfil', icon: CircleUserRound, roles: null }
];

function Brand({ homePath = '/requests' }) {
  return (
    <Link to={homePath} className="brand" aria-label="Compras, ir al inicio">
      <span className="brand-mark">
        <ClipboardCheck size={20} />
      </span>
      <span className="brand-name">Compras</span>
    </Link>
  );
}

function ConnectionPill() {
  const status = useSocketStatus();
  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  return (
    <span
      className={`connection-pill ${isConnected ? 'is-online' : isConnecting ? 'is-connecting' : 'is-offline'}`}
      title={isConnected ? 'Tiempo real conectado' : 'Sin conexión en tiempo real'}
    >
      {isConnecting ? <Spinner size={13} /> : isConnected ? <Wifi size={14} /> : <WifiOff size={14} />}
      <span>{isConnected ? 'En línea' : isConnecting ? 'Conectando' : 'Sin conexión'}</span>
    </span>
  );
}

function LayoutChrome() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const status = useSocketStatus();

  const canManage = isPurchasingRole(user?.role);
  const homePath = canManage ? '/today' : '/requests';
  const todayResource = useTodaySummary(Boolean(user && canManage));
  const urgentCount = todayResource.data?.counts?.urgentTotal ?? 0;

  useRealtime([SOCKET_EVENTS.APPROVAL_REQUESTED], (payload) => {
    const req = payload?.request;
    if (!req || req.approvalRequestedById === user?.id) return;
    todayResource.refresh();
    toast.info(
      `Solicitud #${req.id} (${req.areaName}) requiere autorización${payload?.note ? ` · ${payload.note}` : ''}`,
      {
        duration: 7000,
        action: {
          label: 'Revisar',
          onClick: () => navigate('/today')
        }
      }
    );
  });

  useRealtime([SOCKET_EVENTS.APPROVAL_DECIDED], (payload) => {
    const req = payload?.request;
    if (!req || req.approvalDecidedById === user?.id) return;
    todayResource.refresh();
    if (payload?.decision === APPROVAL_STATUS.APPROVED) {
      toast.success(
        `Se autorizó la compra del pedido #${req.id} (${req.areaName}) por ${payload?.decidedByName || 'Autorizador'}.`,
        {
          duration: 7000,
          action: {
            label: 'Ver',
            onClick: () => navigate('/requests')
          }
        }
      );
    } else {
      toast.error(
        `Pedido #${req.id} (${req.areaName}) no autorizado por ${payload?.decidedByName || 'Autorizador'}${payload?.note ? ` · ${payload.note}` : ''}.`,
        { duration: 7000 }
      );
    }
  });

  useRealtime([SOCKET_EVENTS.RECEIPT_UPDATED], (payload) => {
    const req = payload?.request;
    if (!req || req.receiptConfirmedById === user?.id) return;
    todayResource.refresh();
    if (payload?.receiptStatus === RECEIPT_STATUS.CONFIRMED) {
      toast.success(
        `${req.areaName} (${payload?.actorName || 'Solicitante'}) confirmó recibido el pedido #${req.id}.`,
        { duration: 6000 }
      );
    } else if (payload?.receiptStatus === RECEIPT_STATUS.ISSUE) {
      toast.error(
        `Faltante/daño reportado en pedido #${req.id} (${req.areaName}): ${payload?.note || 'Revisar detalle'}`,
        {
          duration: 8000,
          action: {
            label: 'Revisar',
            onClick: () => navigate('/today')
          }
        }
      );
    }
  });

  useRealtime([SOCKET_EVENTS.REQUEST_NUDGED], (payload) => {
    const req = payload?.request;
    if (!req || req.lastNudgeById === user?.id) return;
    todayResource.refresh();
    toast.info(
      `Seguimiento solicitado · Pedido #${req.id} (${req.areaName})${payload?.note ? `: ${payload.note}` : ''}`,
      {
        duration: 7500,
        action: {
          label: 'Ver',
          onClick: () => navigate('/today')
        }
      }
    );
  });

  const visibleItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  // En barra inferior móvil mantenemos máximo 5 íconos (Admin accede a Perfil desde el avatar superior).
  const bottomItems =
    visibleItems.length > 5 ? visibleItems.filter((item) => item.to !== '/profile') : visibleItems;

  const handleLogout = useCallback(() => {
    logout();
    toast.info('Sesión cerrada.');
    navigate('/login', { replace: true });
  }, [logout, navigate]);

  if (!user) return null;

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <div className="sidebar-top">
          <Brand homePath={homePath} />
          <p className="sidebar-tagline">Solicitudes internas</p>
        </div>

        <nav className="sidebar-nav">
          <p className="sidebar-section-label">Menú</p>
          {visibleItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `sidebar-link ${isActive ? 'is-active' : ''}`.trim()}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{label}</span>
              {to === '/today' && urgentCount > 0 ? (
                <span className="nav-urgent-badge">{urgentCount > 99 ? '99+' : urgentCount}</span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <ConnectionPill />
          <div className="sidebar-user">
            <Link to="/profile" className="sidebar-user-link">
              <span className="avatar avatar-sm" aria-hidden="true">
                {initials(user.name)}
              </span>
              <span className="sidebar-user-copy">
                <strong>{user.name}</strong>
                <small>{user.areaName || 'Sin área'}</small>
              </span>
            </Link>
            <button
              type="button"
              className="icon-btn icon-btn-ghost"
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-body">
        <header className="topbar">
          <Brand homePath={homePath} />
          <div className="topbar-right">
            <span
              className={`topbar-connection ${status === 'connected' ? 'is-online' : 'is-offline'}`}
              role="status"
              aria-label={status === 'connected' ? 'Tiempo real conectado' : 'Sin conexión en tiempo real'}
            >
              <span className="topbar-connection-dot" aria-hidden="true" />
            </span>
            <Link to="/profile" className="avatar avatar-sm" aria-label="Ir a mi perfil">
              {initials(user.name)}
            </Link>
          </div>
        </header>

        <main className="app-main">
          <div className="page-container">
            <BiometricPromptBanner />
            <InstallBanner />
            <Outlet />
          </div>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Navegación inferior">
        {bottomItems.map(({ to, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'is-active' : ''}`.trim()}
          >
            {({ isActive }) => (
              <>
                <span className="bottom-nav-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.85} />
                  {to === '/today' && urgentCount > 0 ? (
                    <span className="bottom-nav-badge">{urgentCount > 99 ? '99+' : urgentCount}</span>
                  ) : null}
                </span>
                <span>{short}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function AppLayout() {
  return (
    <SocketProvider>
      <LayoutChrome />
    </SocketProvider>
  );
}
