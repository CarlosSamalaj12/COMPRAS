import { Navigate } from 'react-router-dom';
import { BellRing, ClipboardCheck, ListChecks, Zap } from 'lucide-react';
import { LoginForm } from '../features/auth/components/LoginForm.jsx';
import { useAuthStore } from '../store/authStore.js';

const FEATURES = [
  { icon: Zap, title: 'Tiempo real', text: 'Cada cambio de estado llega al instante a tu área.' },
  { icon: ClipboardCheck, title: 'Un clic por estado', text: 'Compras actualiza cada pedido desde el celular.' },
  { icon: ListChecks, title: 'Compras del día', text: 'Lista rápida compartida para el equipo de Compras.' },
  { icon: BellRing, title: 'Avisos push', text: 'Recibe alertas cuando tu pedido avance.' }
];

export function LoginPage() {
  const status = useAuthStore((state) => state.status);
  if (status === 'authenticated') return <Navigate to="/requests" replace />;

  return (
    <div className="login-page">
      <section className="login-brand-panel" aria-hidden="true">
        <div className="brand brand-light">
          <span className="brand-mark">
            <ClipboardCheck size={22} />
          </span>
          <span className="brand-name">Compras</span>
        </div>

        <div className="login-brand-copy">
          <p className="eyebrow eyebrow-light">Solicitudes internas</p>
          <h1>Del área a Compras, sin WhatsApp ni papeles.</h1>
          <p>
            Centraliza pedidos, da seguimiento a cada estado y coordina las compras del día desde cualquier
            dispositivo.
          </p>
        </div>

        <ul className="login-feature-list">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="login-feature-icon">
                <Icon size={18} />
              </span>
              <div>
                <strong>{title}</strong>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>

        <p className="login-brand-foot">Instálala en tu celular como app y recibe notificaciones.</p>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <div className="brand login-mobile-brand">
            <span className="brand-mark">
              <ClipboardCheck size={20} />
            </span>
            <span className="brand-name">Compras</span>
          </div>

          <p className="eyebrow">Bienvenido</p>
          <h2>Inicia sesión</h2>
          <p className="login-subtitle">Usa el correo y la contraseña que te asignó el administrador.</p>

          <LoginForm />

          <p className="login-help">¿No tienes acceso? Solicítalo al administrador del sistema.</p>
        </div>
      </section>
    </div>
  );
}
