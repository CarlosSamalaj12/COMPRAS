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
  const [busy, setBusy] = useState(null); // 'enabling' | 'disabling' | 'testing' | 'testing-delayed'
  const [message, setMessage] = useState(null);
  const [lastDelivery, setLastDelivery] = useState(null);
  const [lastReceived, setLastReceived] = useState(null);
  const [countdown, setCountdown] = useState(0);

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

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const onSwMessage = (event) => {
      if (event.data?.type === 'PUSH_RECEIVED') {
        setLastReceived({
          at: new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          title: event.data.payload?.title || 'Compras'
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  useEffect(() => {
    if (countdown <= 0) return undefined;
    const timer = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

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
      const result = await sendTestPush({ delaySeconds: 0 });
      setLastDelivery({
        provider: result?.provider || state.data?.provider || 'Push',
        statusCode: result?.statusCode || 201,
        at: new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      });
      setMessage({
        type: 'success',
        text: `Enviada vía ${result?.provider || 'Push'} (HTTP ${result?.statusCode || 201}). En iPhone, si la app está abierta o hay Modo de Concentración activo, usa «Probar en 5 seg» y bloquea la pantalla.`
      });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudo enviar la notificación de prueba.' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const testDelayed = async (seconds = 5) => {
    setBusy('testing-delayed');
    setMessage(null);
    try {
      const result = await sendTestPush({ delaySeconds: seconds });
      setCountdown(seconds);
      setMessage({
        type: 'success',
        text: `Aviso programado en ${seconds} segundos (${result?.provider || 'Push'}). Minimiza la app o bloquea tu pantalla ahora para ver el banner.`
      });
      return true;
    } catch (error) {
      setMessage({ type: 'error', text: error?.message || 'No se pudo programar la notificación de prueba.' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  return {
    ...state,
    busy,
    message,
    lastDelivery,
    lastReceived,
    countdown,
    enable,
    disable,
    test,
    testDelayed,
    reload: load,
    clearMessage: () => setMessage(null)
  };
}
