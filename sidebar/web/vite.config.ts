import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  envDir: '../..',
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api/sidebar': 'http://127.0.0.1:3002' },
  },
});
