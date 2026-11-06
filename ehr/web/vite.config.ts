import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    {
      // Replace Vite's URL list with the one link to open (the sidebar runs inside this page)
      name: 'demo-link',
      configureServer(server) {
        server.printUrls = () => {
          const url = server.resolvedUrls?.local[0] ?? 'http://localhost:5173/';
          server.config.logger.info(`
  [1m[32m➜  Open the demo: ${url}[0m
`);
        };
      },
    },
  ],
  envDir: '../..',
  // Only EHR_WEB_* settings are bundled into the browser
  envPrefix: 'EHR_WEB_',
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api/ehr': 'http://127.0.0.1:3001' },
  },
});
