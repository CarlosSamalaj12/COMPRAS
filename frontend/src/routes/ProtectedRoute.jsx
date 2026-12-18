import { Navigate, useLocation } from 'react-router-dom';
import { ClipboardCheck } from 'lucide-react';
import { Spinner } from '../components/Spinner.jsx';
import { useAuthStore } from '../store/authStore.js';

function SessionSplash() {
  return (
    <div className="app-splash" role="status" aria-live="polite">
      <span className="brand-mark brand-mark-lg">
        <ClipboardCheck size={28} />
      </span>
      <strong>Compras</strong>
      <span className="app-splash-loader">
        <Spinner size={18} /> Cargando tu sesión…
      </span>
    </div>
  );
}

export function ProtectedRoute({ children }) {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'checking') return <SessionSplash />;
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return children;
}

export function RoleRoute({ roles, children }) {
  const user = useAuthStore((state) => state.user);
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/requests" replace />;
  return children;
}
