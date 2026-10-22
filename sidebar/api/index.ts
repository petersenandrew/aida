import { Router } from 'express';

export const sidebarRouter = Router();

sidebarRouter.get('/health', (_req, res) => {
  res.json({ side: 'sidebar', ok: true });
});
