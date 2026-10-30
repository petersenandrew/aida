import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  envDir: '../..',
  // Only SIDEBAR_WEB_* settings are bundled into the browser
  envPrefix: 'SIDEBAR_WEB_',
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api/sidebar': 'http://127.0.0.1:3002' },
  },
});
