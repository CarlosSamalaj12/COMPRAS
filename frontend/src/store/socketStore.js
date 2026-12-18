import { create } from 'zustand';

export const useSocketStore = create((set) => ({
  status: 'disconnected', // connected | connecting | disconnected
  setStatus: (status) => set({ status })
}));
