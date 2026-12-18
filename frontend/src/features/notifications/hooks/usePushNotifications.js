import { useCallback, useEffect, useState } from 'react';
import {
  disablePush,
  enablePush,
  getPushState,
  sendTestPush
} from '../services/pushService.js';

export function usePushNotifications() {
  const [state, setState] = useState({
    status: 'loading',
    data: null,
    error: null
  });
  const [busy, setBusy] = useState(null); // 'enabling' | 'disabling' | 'testing'
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await getPushState();
      setState({ status: 'success', data, error: null });
    } catch (error) {
      setState({ status: 'error', data: null, error });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const enable = async () => {
    setBusy('enabling');
    setMessage(null);
    try {
      const data = await enablePush();
      setState({ status: 'success', data, error: null });
      setMessage({ type: 'success', text: 'Notificaciones activadas en este dispositivo.' });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudieron activar las notificaciones.' });
      await load();
      return false;
    } finally {
      setBusy(null);
    }
  };

  const disable = async () => {
    setBusy('disabling');
    setMessage(null);
    try {
      const data = await disablePush();
      setState({ status: 'success', data, error: null });
      setMessage({ type: 'success', text: 'Notificaciones desactivadas en este dispositivo.' });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudieron desactivar las notificaciones.' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    setBusy('testing');
    setMessage(null);
    try {
      await sendTestPush();
      setMessage({ type: 'success', text: 'Notificación de prueba enviada. Revisa tu dispositivo.' });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudo enviar la notificación de prueba.' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return {
    ...state,
    busy,
    message,
    enable,
    disable,
    test,
    reload: load,
    clearMessage: () => setMessage(null)
  };
}
