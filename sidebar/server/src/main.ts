import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createSidebarModels, demoModel, stubModel } from './model';
import { createSidebarRouter } from './routes';

const app = express();
app.use(express.json());
// Demo mode never calls a model: rule-built views, streamed in as if one were writing them
app.use('/api/sidebar/demo', createSidebarRouter({ stage: stubModel, compose: demoModel }, { cacheViews: false }));
app.use('/api/sidebar', createSidebarRouter(createSidebarModels()));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(502).json({ error: error instanceof Error ? error.message : 'Sidebar request failed' });
});
const here = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.resolve(here, '../../web/dist')));
const port = Number(process.env.SIDEBAR_SERVER_PORT ?? 3002);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => console.log(`Sidebar server running at http://${host}:${port}`));
