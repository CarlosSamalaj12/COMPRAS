import { create } from 'zustand';
import { authApi } from '../features/auth/services/authService.js';
import {
  USER_STORAGE_KEY,
  setAccessToken,
  setUnauthorizedHandler
} from '../services/httpClient.js';

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistUser(user) {
  try {
    if (user) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // Sin persistencia disponible.
  }
}

const storedUser = readStoredUser();
const storedToken = (() => {
  try {
    return localStorage.getItem('compras_token');
  } catch {
    return null;
  }
})();

export const useAuthStore = create((set, get) => ({
  user: storedUser,
  token: storedToken,
  status: 'checking', // checking | authenticated | unauthenticated
  loginLoading: false,
  error: null,
  justLoggedInWithPassword: false,

  bootstrap: async () => {
    const { token } = get();
    if (!token) {
      set({ status: 'unauthenticated', user: null });
      return;
    }

    setAccessToken(token);
    try {
      const data = await authApi.me();
      persistUser(data.user);
      set({ user: data.user, status: 'authenticated', error: null });
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        get().clearSession();
        return;
      }
      // Sin red: si había sesión guardada, permitir la interfaz y reintentar al reconectar.
      const cachedUser = readStoredUser();
      if (cachedUser) set({ user: cachedUser, status: 'authenticated' });
      else get().clearSession();
    }
  },

  login: async (email, password) => {
    set({ loginLoading: true, error: null });
    try {
      const data = await authApi.login(email, password);
      setAccessToken(data.token);
      persistUser(data.user);
      set({
        user: data.user,
        token: data.token,
        status: 'authenticated',
        loginLoading: false,
        error: null,
        justLoggedInWithPassword: true
      });
      return data.user;
    } catch (error) {
      set({ loginLoading: false, error: error?.message || 'No se pudo iniciar sesión.' });
      throw error;
    }
  },

  loginWithSession: ({ token, user }) => {
    setAccessToken(token);
    persistUser(user);
    set({
      user,
      token,
      status: 'authenticated',
      loginLoading: false,
      error: null,
      justLoggedInWithPassword: false
    });
    return user;
  },

  dismissPasswordLoginFlag: () => set({ justLoggedInWithPassword: false }),

  logout: () => {
    get().clearSession();
  },

  clearSession: () => {
    setAccessToken(null);
    persistUser(null);
    set({
      user: null,
      token: null,
      status: 'unauthenticated',
      loginLoading: false,
      error: null,
      justLoggedInWithPassword: false
    });
  },

  setUser: (user) => {
    persistUser(user);
    set({ user });
  },

  syncMe: async () => {
    const { token, status } = get();
    if (!token || status !== 'authenticated') return null;
    try {
      const data = await authApi.me();
      if (data?.user) {
        persistUser(data.user);
        set({ user: data.user });
        return data.user;
      }
      return null;
    } catch (error) {
      if (error?.status === 401 || error?.status === 403) {
        get().clearSession();
      }
      return null;
    }
  },

  clearError: () => set({ error: null })
}));

setUnauthorizedHandler(() => {
  useAuthStore.getState().clearSession();
});
