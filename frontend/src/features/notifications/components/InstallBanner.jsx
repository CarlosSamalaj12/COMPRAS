import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { promptInstall, usePwaStore } from '../../../store/pwaStore.js';

const DISMISS_KEY = 'compras_install_banner_dismissed';

export function InstallBanner() {
  const installPrompt = usePwaStore((state) => state.installPrompt);
  const isIOS = usePwaStore((state) => state.isIOS);
  const installed = usePwaStore((state) => state.installed);
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (hidden || installed) return null;
  if (!installPrompt && !isIOS) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Sin sessionStorage.
    }
    setHidden(true);
  };

  return (
    <aside className="install-banner" aria-label="Instalar aplicación">
      <span className="install-banner-icon">
        {installPrompt ? <Download size={18} aria-hidden="true" /> : <Smartphone size={18} aria-hidden="true" />}
      </span>
      <div className="install-banner-copy">
        {installPrompt ? (
          <>
            <strong>Instala Compras en este dispositivo</strong>
            <span>Acceso directo, pantalla completa y notificaciones push.</span>
          </>
        ) : (
          <>
            <strong>Instala Compras en tu iPhone o iPad</strong>
            <span>
              Toca <Share size={13} className="inline-icon" aria-hidden="true" /> Compartir → “Añadir a pantalla de inicio”.
            </span>
          </>
        )}
      </div>
      <div className="install-banner-actions">
        {installPrompt ? (
          <Button size="sm" onClick={() => promptInstall()}>
            Instalar
          </Button>
        ) : (
          <Link to="/profile" className="btn btn-secondary btn-sm" onClick={dismiss}>
            Ver pasos
          </Link>
        )}
        <button type="button" className="icon-btn icon-btn-ghost" onClick={dismiss} aria-label="Ocultar aviso de instalación">
          <X size={17} />
        </button>
      </div>
    </aside>
  );
}
