import { useMemo, useState } from 'react';
import { Fingerprint, Info, Plus, Smartphone, Trash2 } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { ConfirmDialog } from '../../../components/ConfirmDialog.jsx';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { useAuthStore } from '../../../store/authStore.js';
import { toast } from '../../../store/toastStore.js';
import { SOCKET_EVENTS } from '../../../utils/constants.js';
import { formatDateTime, pluralize } from '../../../utils/format.js';
import {
  formatPasskeyError,
  getBiometricEnvironment,
  markDeviceEnrolled,
  passkeyApi
} from '../services/passkeyService.js';

export function BiometricPasskeyCard() {
  const user = useAuthStore((state) => state.user);
  const env = useMemo(() => getBiometricEnvironment(), []);
  const { data, refresh } = useAsyncResource(() => passkeyApi.list(), [user?.id]);
  useRealtime([SOCKET_EVENTS.PASSKEY_CHANGED], () => refresh());
  const [registering, setRegistering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const passkeys = data || [];
  const canEnroll = env.supported && env.secureDomain;

  const handleRegister = async () => {
    if (!user || registering) return;
    setRegistering(true);
    try {
      const created = await passkeyApi.register(user.id);
      toast.success(`${env.label} activado (${created.deviceName}).`);
      refresh();
    } catch (error) {
      toast.error(formatPasskeyError(error));
    } finally {
      setRegistering(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await passkeyApi.remove(deleteTarget.id);
      if (passkeys.length <= 1 && user?.id) {
        markDeviceEnrolled(user.id, false);
      }
      setDeleteTarget(null);
      toast.info('Acceso biométrico eliminado.');
      refresh();
    } catch (error) {
      toast.error(error?.message || 'No se pudo eliminar el acceso biométrico.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="card profile-card biometric-card">
        <div className="biometric-card-top">
          <span className="biometric-card-icon" aria-hidden="true">
            <Fingerprint size={22} />
          </span>
          <div className="biometric-card-copy">
            <div className="biometric-card-title-row">
              <h2>Acceso con huella / Face ID</h2>
              <span className={`badge ${passkeys.length > 0 ? 'badge-green' : 'badge-neutral'}`}>
                {passkeys.length > 0 ? pluralize(passkeys.length, 'dispositivo') : 'Sin activar'}
              </span>
            </div>
            <p>
              Inicia sesión al instante con la biometría de tu celular o computadora sin escribir correo ni contraseña.
              Puedes registrar varios dispositivos.
            </p>
          </div>
        </div>

        {!canEnroll ? (
          <div className="alert alert-info">
            <Info size={16} aria-hidden="true" />
            <span>{env.reason}</span>
          </div>
        ) : (
          <div className="biometric-card-actions">
            <Button onClick={handleRegister} loading={registering}>
              <Plus size={16} aria-hidden="true" />
              <span>Activar {env.label} en este dispositivo</span>
            </Button>
          </div>
        )}

        {passkeys.length > 0 ? (
          <ul className="biometric-device-list" aria-label="Dispositivos biométricos registrados">
            {passkeys.map((item) => (
              <li key={item.id} className="biometric-device-row">
                <span className="biometric-device-icon" aria-hidden="true">
                  <Smartphone size={17} />
                </span>
                <div className="biometric-device-info">
                  <strong>{item.deviceName}</strong>
                  <small>
                    Registrado: {formatDateTime(item.createdAt)}
                    {item.lastUsedAt ? ` · Último uso: ${formatDateTime(item.lastUsedAt)}` : ''}
                  </small>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn-ghost biometric-revoke-btn"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Revocar ${item.deviceName}`}
                  title="Eliminar dispositivo"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="¿Revocar acceso biométrico?"
        message={
          deleteTarget
            ? `El dispositivo “${deleteTarget.deviceName}” ya no podrá ingresar con huella o Face ID hasta volverlo a activar.`
            : ''
        }
        confirmLabel="Sí, revocar"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => (deleting ? null : setDeleteTarget(null))}
      />
    </>
  );
}
