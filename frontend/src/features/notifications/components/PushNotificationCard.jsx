import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  Info,
  Share,
  Smartphone
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { ErrorState, LoadingBlock } from '../../../components/StateViews.jsx';
import { usePushNotifications } from '../hooks/usePushNotifications.js';

function IOSSteps() {
  return (
    <ol className="push-steps">
      <li>
        <span>1</span> Abre esta página en <strong>Safari</strong>.
      </li>
      <li>
        <span>2</span> Toca <Share size={14} className="inline-icon" aria-hidden="true" /> <strong>Compartir</strong> y elige{' '}
        <strong>“Añadir a pantalla de inicio”</strong>.
      </li>
      <li>
        <span>3</span> Abre <strong>Compras</strong> desde el ícono de la pantalla de inicio, entra a Perfil y activa las notificaciones.
      </li>
    </ol>
  );
}

export function PushNotificationCard() {
  const {
    status,
    data,
    error,
    busy,
    message,
    lastDelivery,
    lastReceived,
    countdown,
    enable,
    disable,
    test,
    testDelayed,
    reload
  } = usePushNotifications();

  if (status === 'loading' && !data) {
    return (
      <section className="card profile-card">
        <LoadingBlock label="Revisando notificaciones…" />
      </section>
    );
  }

  if (status === 'error' && !data) {
    return (
      <section className="card profile-card">
        <div className="card-heading">
          <div>
            <h2>Notificaciones push</h2>
            <p>Avisos de nuevas solicitudes y cambios de estado.</p>
          </div>
        </div>
        <ErrorState error={error} onRetry={reload} title="No se pudo revisar el estado de las notificaciones" />
      </section>
    );
  }

  const supported = data?.supported;
  const subscribed = data?.subscribed;
  const needsIOSInstall = data?.isIOS && !data?.standalone;
  const permissionDenied = data?.permission === 'denied';

  return (
    <section className="card profile-card">
      <div className="card-heading card-heading-split">
        <div>
          <h2>Notificaciones push</h2>
          <p>Avisos de nuevas solicitudes y cambios de estado, incluso con la app cerrada.</p>
        </div>
        {supported && !needsIOSInstall ? (
          <span className={`badge ${subscribed ? 'badge-green' : 'badge-neutral'}`}>
            {subscribed ? 'Activadas' : 'Desactivadas'}
          </span>
        ) : null}
      </div>

      {!supported ? (
        <div className="alert alert-info">
          <Info size={18} aria-hidden="true" />
          <p>Este navegador no soporta notificaciones push. Prueba con Chrome, Edge, Firefox o Safari actualizado.</p>
        </div>
      ) : null}

      {supported && needsIOSInstall ? (
        <div className="push-ios-box">
          <p className="push-ios-title">
            <Smartphone size={17} aria-hidden="true" /> En iPhone o iPad, primero instala la app
          </p>
          <p>Las notificaciones push de iOS solo funcionan si Compras está agregada a la pantalla de inicio.</p>
          <IOSSteps />
        </div>
      ) : null}

      {supported && !needsIOSInstall ? (
        <>
          {permissionDenied ? (
            <div className="alert alert-warning">
              <AlertCircle size={18} aria-hidden="true" />
              <p>
                {data?.isIOS
                  ? 'Las notificaciones están bloqueadas en iOS. Ve a Ajustes → Notificaciones → Compras, activa Permitir notificaciones y vuelve a abrir la app.'
                  : 'Las notificaciones están bloqueadas en este navegador. Haz clic en el ícono de ajustes o candado junto a la dirección web (arriba a la izquierda) → Notificaciones → Permitir y recarga la página.'}
              </p>
            </div>
          ) : null}

          <p className="push-description">
            {subscribed
              ? 'Este dispositivo recibirá avisos de Compras. En celular te recomendamos «Probar en 5 seg» y minimizar o bloquear la pantalla para ver el banner del sistema.'
              : 'Activa las notificaciones en este dispositivo para recibir avisos cuando tu solicitud cambie de estado.'}
          </p>

          <div className="push-actions">
            {!subscribed ? (
              <Button onClick={enable} loading={busy === 'enabling'} disabled={busy !== null || permissionDenied}>
                <Bell size={17} aria-hidden="true" /> {busy === 'enabling' ? 'Activando…' : 'Activar notificaciones'}
              </Button>
            ) : (
              <>
                <Button
                  onClick={() => testDelayed(5)}
                  loading={busy === 'testing-delayed'}
                  disabled={busy !== null || countdown > 0}
                >
                  <Clock size={17} aria-hidden="true" />{' '}
                  {countdown > 0 ? `Enviando en ${countdown}s… minimiza la app` : 'Probar en 5 seg (minimiza)'}
                </Button>
                <Button variant="secondary" onClick={test} loading={busy === 'testing'} disabled={busy !== null}>
                  <BellRing size={17} aria-hidden="true" /> {busy === 'testing' ? 'Enviando…' : 'Probar ahora'}
                </Button>
                <Button variant="ghost" onClick={disable} loading={busy === 'disabling'} disabled={busy !== null}>
                  <BellOff size={17} aria-hidden="true" /> {busy === 'disabling' ? 'Desactivando…' : 'Desactivar en este dispositivo'}
                </Button>
              </>
            )}
          </div>

          {lastReceived ? (
            <div className="alert alert-success" role="status">
              <CheckCircle2 size={18} aria-hidden="true" />
              <p>
                <strong>¡Aviso recibido por este dispositivo!</strong> ({lastReceived.at}) — Si no viste el banner en
                pantalla, revisa el Modo de Concentración (Focus) o Ajustes → Notificaciones → Compras.
              </p>
            </div>
          ) : null}

          {message ? (
            <div className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-error'}`} role="status">
              {message.type === 'success' ? (
                <CheckCircle2 size={18} aria-hidden="true" />
              ) : (
                <AlertCircle size={18} aria-hidden="true" />
              )}
              <p>{message.text}</p>
            </div>
          ) : null}

          {subscribed ? (
            <p className="push-diag-line">
              <span>Canal: {data?.provider || 'Activo'}</span>
              {data?.swVersion ? <span> · SW: {data.swVersion}</span> : null}
              {lastDelivery ? (
                <span>
                  {' '}
                  · Último envío: HTTP {lastDelivery.statusCode} ({lastDelivery.at})
                </span>
              ) : null}
            </p>
          ) : null}

          <p className="push-footnote">
            En Android funciona desde el navegador o con la app instalada. En iOS requiere la PWA instalada en la
            pantalla de inicio (y tener Permitir notificaciones activado en Ajustes → Notificaciones → Compras).
          </p>
        </>
      ) : null}
    </section>
  );
}
