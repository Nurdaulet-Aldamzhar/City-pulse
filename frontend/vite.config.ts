import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// В разработке запросы /api уходят на бэкенд (NestJS, порт 3000).
// Адрес можно поменять: VITE_API_URL=http://localhost:4000 npm run dev -w frontend
const apiUrl = process.env.VITE_API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: apiUrl, changeOrigin: true },
    },
  },
});
