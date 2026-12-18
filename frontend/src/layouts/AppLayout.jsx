import { useCallback } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart2,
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
import { SocketProvider, useSocketStatus } from '../hooks/useSocket.jsx';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import { ROLES } from '../utils/constants.js';
import { initials } from '../utils/format.js';

const NAV_ITEMS = [
  { to: '/requests', label: 'Solicitudes', short: 'Solicitudes', icon: ClipboardList, roles: null },
  {
    to: '/daily-shopping',
    label: 'Compras del día',
    short: 'Del día',
    icon: ShoppingBag,
    roles: [ROLES.COMPRAS, ROLES.ADMIN]
  },
  { to: '/reports', label: 'Reportes', short: 'Reportes', icon: BarChart2, roles: [ROLES.COMPRAS, ROLES.ADMIN] },
  { to: '/admin', label: 'Administración', short: 'Admin', icon: Settings2, roles: [ROLES.ADMIN] },
  { to: '/profile', label: 'Mi perfil', short: 'Perfil', icon: CircleUserRound, roles: null }
];

function Brand() {
  return (
    <Link to="/requests" className="brand" aria-label="Compras, ir a solicitudes">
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

  const visibleItems = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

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
          <Brand />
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
          <Brand />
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
        {visibleItems.map(({ to, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `bottom-nav-link ${isActive ? 'is-active' : ''}`.trim()}
          >
            {({ isActive }) => (
              <>
                <span className="bottom-nav-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={isActive ? 2.3 : 1.85} />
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
