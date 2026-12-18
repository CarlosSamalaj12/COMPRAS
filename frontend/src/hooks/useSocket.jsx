import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { connectSocket, disconnectSocket } from '../services/socketClient.js';
import { useAuthStore } from '../store/authStore.js';
import { useSocketStore } from '../store/socketStore.js';
import { toast } from '../store/toastStore.js';
import { ROLE_META, SOCKET_EVENTS } from '../utils/constants.js';

const SocketContext = createContext(null);

/**
 * Mantiene una sola conexión Socket.io por sesión, sincroniza cambios en vivo del
 * propio usuario (departamento, rol, nombre, desactivación) y comparte el socket.
 */
export function SocketProvider({ children }) {
  const token = useAuthStore((state) => state.token);
  const setStatus = useSocketStore((state) => state.setStatus);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setStatus('disconnected');
      return undefined;
    }

    const instance = connectSocket(token, { onStatus: setStatus });
    setSocket(instance);

    const onUserUpdated = (updated) => {
      const state = useAuthStore.getState();
      const current = state.user;
      if (!current || !updated || updated.id !== current.id) return;

      if (!updated.active) {
        state.clearSession();
        toast.error('Tu cuenta fue desactivada por un administrador.');
        return;
      }

      const areaChanged = updated.areaId !== current.areaId || updated.areaName !== current.areaName;
      const roleChanged = updated.role !== current.role;

      state.setUser(updated);

      if (areaChanged) {
        toast.info(
          updated.areaName
            ? `Tu departamento se actualizó a “${updated.areaName}”.`
            : 'Se retiró tu departamento asignado.'
        );
      } else if (roleChanged) {
        const label = ROLE_META[updated.role]?.label || updated.role;
        toast.info(`Tu rol se actualizó a ${label}.`);
      }
    };

    const onUserDeleted = (payload) => {
      const state = useAuthStore.getState();
      if (!state.user || !payload || payload.id !== state.user.id) return;
      state.clearSession();
      toast.error('Tu usuario fue eliminado por un administrador.');
    };

    const onAreaChanged = (payload) => {
      const state = useAuthStore.getState();
      const current = state.user;
      if (!current || !payload) return;

      if (payload.action === 'updated' && payload.area?.id === current.areaId) {
        const nextAreaName = payload.area.name;
        const renamed = nextAreaName !== current.areaName;
        state.setUser({
          ...current,
          areaName: nextAreaName,
          areaIsPurchasing: Boolean(payload.area.isPurchasing)
        });
        if (renamed) {
          toast.info(`Tu departamento ahora se llama “${nextAreaName}”.`);
        }
      } else if (payload.action === 'deleted' && payload.id === current.areaId) {
        void state.syncMe();
      }
    };

    const onReady = () => {
      // Al reconectar tras suspensión en móvil, sincroniza datos del usuario por si cambió algo offline.
      void useAuthStore.getState().syncMe();
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void useAuthStore.getState().syncMe();
      }
    };

    instance.on(SOCKET_EVENTS.USER_UPDATED, onUserUpdated);
    instance.on(SOCKET_EVENTS.USER_DELETED, onUserDeleted);
    instance.on(SOCKET_EVENTS.AREA_CHANGED, onAreaChanged);
    instance.on('socket:ready', onReady);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      instance.off(SOCKET_EVENTS.USER_UPDATED, onUserUpdated);
      instance.off(SOCKET_EVENTS.USER_DELETED, onUserDeleted);
      instance.off(SOCKET_EVENTS.AREA_CHANGED, onAreaChanged);
      instance.off('socket:ready', onReady);
      document.removeEventListener('visibilitychange', onVisible);
      disconnectSocket();
      setSocket(null);
      setStatus('disconnected');
    };
  }, [token, setStatus]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

/**
 * Suscribe un callback a uno o varios eventos de Socket.io.
 * Ejemplo: useRealtime([SOCKET_EVENTS.REQUEST_UPDATED], () => refresh())
 */
export function useRealtime(events, handler) {
  const socket = useContext(SocketContext);
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const eventsKey = events.join('|');

  useEffect(() => {
    if (!socket) return undefined;
    const eventNames = eventsKey.split('|');
    const listener = (payload) => handlerRef.current(payload);

    eventNames.forEach((eventName) => socket.on(eventName, listener));
    return () => {
      eventNames.forEach((eventName) => socket.off(eventName, listener));
    };
  }, [socket, eventsKey]);
}

export function useSocketStatus() {
  return useSocketStore((state) => state.status);
}
