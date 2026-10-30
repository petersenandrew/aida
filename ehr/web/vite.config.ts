import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  envDir: '../..',
  // Only EHR_WEB_* settings are bundled into the browser
  envPrefix: 'EHR_WEB_',
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api/ehr': 'http://127.0.0.1:3001' },
  },
});
