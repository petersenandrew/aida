import { Router } from 'express';
import { EhrNotFoundError, ehrClient } from './ehrClient';

export const sidebarRouter = Router();

sidebarRouter.get('/health', (_req, res) => {
  res.json({ side: 'sidebar', ok: true });
});

sidebarRouter.get('/patients/:patientId/context', async (req, res) => {
  try {
    const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(req.params.patientId), ehrClient.getPractitioners()]);
    res.json({ chart, practitioners });
  } catch (error) {
    if (!(error instanceof EhrNotFoundError)) throw error;
    res.status(404).json({ error: 'Patient not found' });
  }
});
