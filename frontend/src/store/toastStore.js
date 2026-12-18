import { create } from 'zustand';

let nextId = 1;

export const useToastStore = create((set) => ({
  toasts: [],
  push: (toast) => {
    const id = nextId++;
    const item = { id, type: 'info', duration: 3600, ...toast };
    set((state) => ({ toasts: [...state.toasts, item] }));
    if (item.duration > 0) {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((entry) => entry.id !== id) }));
      }, item.duration);
    }
    return id;
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((entry) => entry.id !== id) }))
}));

export const toast = {
  success: (message, options = {}) => useToastStore.getState().push({ type: 'success', message, ...options }),
  error: (message, options = {}) => useToastStore.getState().push({ type: 'error', message, duration: 4800, ...options }),
  info: (message, options = {}) => useToastStore.getState().push({ type: 'info', message, ...options })
};
