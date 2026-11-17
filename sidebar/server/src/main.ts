import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createSidebarModels, demoModel, stubModel } from './model';
import { createSidebarRouter } from './routes';

const here = path.dirname(fileURLToPath(import.meta.url));
// The EHR page loads the aida component from here and calls the API directly, so both answer its origin
const ehrOrigin = new URL(process.env.SIDEBAR_SERVER_EHR_WEB_URL ?? 'http://localhost:5173').origin;

const app = express();
app.use((req, res, next) => {
  if (req.headers.origin === ehrOrigin) {
    res.set({ 'access-control-allow-origin': ehrOrigin, 'access-control-allow-headers': 'content-type', vary: 'origin' });
    if (req.method === 'OPTIONS') return void res.sendStatus(204);
  }
  next();
});
// The design team's sidebar component, imported by the EHR at runtime
app.use('/aida-component', express.static(path.resolve(here, '../../component')));
app.use(express.json());
// Demo mode never calls a model: rule-built views, streamed in as if one were writing them
app.use('/api/sidebar/demo', createSidebarRouter({ stage: stubModel, compose: demoModel }, { cacheViews: false }));
app.use('/api/sidebar', createSidebarRouter(createSidebarModels()));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(502).json({ error: error instanceof Error ? error.message : 'Sidebar request failed' });
});
app.use(express.static(path.resolve(here, '../../web/dist')));
const port = Number(process.env.SIDEBAR_SERVER_PORT ?? 3002);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => console.log(`Sidebar server running at http://${host}:${port}`));
