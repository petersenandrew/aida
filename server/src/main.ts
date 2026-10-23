import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ehrRouter } from '@app/ehr/api';
import { sidebarRouter } from '@app/sidebar/api';

const app = express();
app.use(express.json());
app.use('/api/ehr', ehrRouter);
app.use('/api/sidebar', sidebarRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
});
const here = path.dirname(fileURLToPath(import.meta.url));
app.use(express.static(path.resolve(here, '../../web/dist')));
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => console.log(`Server running at http://${host}:${port}`));
