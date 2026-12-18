import { useEffect, useMemo, useState } from 'react';
import { Fingerprint, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { useAuthStore } from '../../../store/authStore.js';
import { toast } from '../../../store/toastStore.js';
import {
  dismissBiometricPrompt,
  formatPasskeyError,
  getBiometricEnvironment,
  isBiometricPromptDismissed,
  isDeviceEnrolled,
  isPlatformAuthenticatorAvailable,
  passkeyApi
} from '../services/passkeyService.js';

export function BiometricPromptBanner() {
  const user = useAuthStore((state) => state.user);
  const justLoggedInWithPassword = useAuthStore((state) => state.justLoggedInWithPassword);
  const dismissFlag = useAuthStore((state) => state.dismissPasswordLoginFlag);

  const env = useMemo(() => getBiometricEnvironment(), []);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id || !justLoggedInWithPassword) return undefined;
    if (!env.supported || !env.secureDomain) return undefined;
    if (isDeviceEnrolled(user.id) || isBiometricPromptDismissed(user.id)) return undefined;

    let cancelled = false;
    isPlatformAuthenticatorAvailable().then((available) => {
      if (!cancelled && available) setVisible(true);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, justLoggedInWithPassword, env.supported, env.secureDomain]);

  if (!visible || !user) return null;

  const handleDismiss = () => {
    dismissBiometricPrompt(user.id);
    dismissFlag();
    setVisible(false);
  };

  const handleActivate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await passkeyApi.register(user.id);
      dismissFlag();
      setVisible(false);
      toast.success(`¡Listo! Ya puedes ingresar con ${env.label} en este dispositivo.`);
    } catch (error) {
      toast.error(formatPasskeyError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="biometric-banner" role="region" aria-label="Activar acceso biométrico">
      <span className="biometric-banner-icon" aria-hidden="true">
        <Fingerprint size={20} />
      </span>
      <div className="biometric-banner-copy">
        <strong>Entra más rápido con {env.label}</strong>
        <span>Activa tu huella o reconocimiento facial en este dispositivo para entrar en un toque.</span>
      </div>
      <div className="biometric-banner-actions">
        <Button size="sm" onClick={handleActivate} loading={busy}>
          Activar
        </Button>
        <button
          type="button"
          className="icon-btn icon-btn-ghost"
          onClick={handleDismiss}
          disabled={busy}
          aria-label="Ahora no"
        >
          <X size={17} />
        </button>
      </div>
    </div>
  );
}
