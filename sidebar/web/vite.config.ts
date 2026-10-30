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
    proxy: {
      '/api/sidebar': {
        target: 'http://127.0.0.1:3002',
        // Pass the browser's disconnect on to the server, so a cancelled view stops its model calls
        // and a closed debug stream unsubscribes. The proxy doesn't do this on its own.
        configure: (proxy) => proxy.on('proxyReq', (proxyReq, _req, res) => {
          res.on('close', () => {
            if (!res.writableFinished) proxyReq.destroy();
          });
        }),
      },
    },
  },
});
