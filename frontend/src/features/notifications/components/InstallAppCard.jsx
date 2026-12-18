import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { promptInstall, usePwaStore } from '../../../store/pwaStore.js';
import { toast } from '../../../store/toastStore.js';

export function InstallAppCard() {
  const installPrompt = usePwaStore((state) => state.installPrompt);
  const installed = usePwaStore((state) => state.installed);
  const isIOS = usePwaStore((state) => state.isIOS);

  const handleInstall = async () => {
    const accepted = await promptInstall();
    if (accepted) toast.success('Instalación iniciada. Busca Compras en tu pantalla de inicio.');
  };

  return (
    <section className="card profile-card">
      <div className="card-heading card-heading-split">
        <div>
          <h2>Instalar aplicación</h2>
          <p>Compras es una PWA: funciona a pantalla completa y se abre desde tu pantalla de inicio.</p>
        </div>
        {installed ? (
          <span className="badge badge-green">
            <CheckCircle2 size={13} aria-hidden="true" /> Instalada
          </span>
        ) : null}
      </div>

      {installed ? (
        <p className="push-description">Ya estás usando Compras como aplicación instalada en este dispositivo.</p>
      ) : isIOS ? (
        <div className="push-ios-box">
          <p className="push-ios-title">
            <Share size={17} aria-hidden="true" /> Instalar en iPhone o iPad
          </p>
          <ol className="push-steps">
            <li>
              <span>1</span> Abre esta página en <strong>Safari</strong>.
            </li>
            <li>
              <span>2</span> Toca <strong>Compartir</strong> y elige <strong>“Añadir a pantalla de inicio”</strong>.
            </li>
            <li>
              <span>3</span> Confirma con <strong>Añadir</strong>. La app aparecerá como <strong>Compras</strong>.
            </li>
          </ol>
        </div>
      ) : installPrompt ? (
        <div className="push-actions">
          <Button onClick={handleInstall}>
            <Download size={17} aria-hidden="true" /> Instalar Compras
          </Button>
        </div>
      ) : (
        <div className="alert alert-info">
          <Smartphone size={18} aria-hidden="true" />
          <p>
            Tu navegador no muestra la instalación automática. Abre el menú del navegador y elige{' '}
            <strong>“Instalar app”</strong> o <strong>“Agregar a pantalla de inicio”</strong>.
          </p>
        </div>
      )}
    </section>
  );
}
