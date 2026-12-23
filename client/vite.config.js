import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React dev server (port 5173) forwards /api calls to Express (port 5000),
// so the browser still sees a single origin and cookies just work.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:5000' } },
});
