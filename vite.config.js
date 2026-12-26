import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev:api` serves the Worker + local D1 on :8787; the frontend proxies /api to it.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    proxy: { '/api': 'http://localhost:8787' }
  }
});
