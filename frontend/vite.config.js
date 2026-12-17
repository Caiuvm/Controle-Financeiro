import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Subpasta onde o site será servido (GitHub Pages de projeto: "/nome-do-repositorio/").
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:3333', changeOrigin: true } },
  },
  build: {
    rollupOptions: {
      output: {
        // Bibliotecas em um chunk separado: cache de longo prazo entre deploys.
        manualChunks: (id) => (id.includes('node_modules') ? 'vendor' : undefined),
      },
    },
  },
});
