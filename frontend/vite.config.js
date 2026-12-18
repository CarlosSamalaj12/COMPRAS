import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API_PROXY = {
  '/api': {
    target: 'http://127.0.0.1:4000',
    changeOrigin: false
  },
  '/uploads': {
    target: 'http://127.0.0.1:4000',
    changeOrigin: false
  },
  '/socket.io': {
    target: 'http://127.0.0.1:4000',
    ws: true,
    changeOrigin: false
  }
};

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: API_PROXY
  },
  preview: {
    port: 4173,
    host: true,
    allowedHosts: true,
    proxy: API_PROXY
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
