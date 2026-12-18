import { useNavigate } from 'react-router-dom';
import { AtSign, Building2, LogOut, ShieldCheck } from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { BiometricPasskeyCard } from '../features/auth/components/BiometricPasskeyCard.jsx';
import { InstallAppCard } from '../features/notifications/components/InstallAppCard.jsx';
import { PushNotificationCard } from '../features/notifications/components/PushNotificationCard.jsx';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import { ROLE_META } from '../utils/constants.js';
import { initials } from '../utils/format.js';

export function ProfilePage() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  if (!user) return null;
  const roleMeta = ROLE_META[user.role] || { label: user.role, tone: 'neutral' };

  const handleLogout = () => {
    logout();
    toast.info('Sesión cerrada.');
    navigate('/login', { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="Tu cuenta"
        title="Mi perfil"
        subtitle="Datos de acceso, notificaciones push e instalación de la app en este dispositivo."
      />

      <section className="page-content profile-layout">
        <div className="card profile-card profile-identity">
          <span className="avatar avatar-lg" aria-hidden="true">
            {initials(user.name)}
          </span>
          <div className="profile-identity-copy">
            <h2>{user.name}</h2>
            <div className="profile-badges">
              <span className={`badge badge-${roleMeta.tone}`}>
                <ShieldCheck size={13} aria-hidden="true" /> {roleMeta.label}
              </span>
              <span className="badge badge-neutral">
                <Building2 size={13} aria-hidden="true" /> {user.areaName || 'Sin área asignada'}
              </span>
            </div>
            <p className="profile-email">
              <AtSign size={15} aria-hidden="true" /> {user.email}
            </p>
          </div>
          <Button variant="secondary" onClick={handleLogout} className="profile-logout">
            <LogOut size={17} aria-hidden="true" /> Cerrar sesión
          </Button>
        </div>

        <BiometricPasskeyCard />
        <PushNotificationCard />
        <InstallAppCard />
      </section>
    </>
  );
}
