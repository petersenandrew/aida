import { Router } from 'express';
import { nurseContextSchema } from '@app/contracts';
import { sidebarViewSchema, type StageAssessment } from '@app/contracts/sidebar';
import { composeView } from './composeView';
import { assessDischargeStage } from './dischargeStage';
import { EhrNotFoundError, ehrClient } from './ehrClient';
import type { ModelClient } from './model';
import { toSnapshot } from './snapshot';

export function createSidebarRouter(model: ModelClient) {
  const sidebarRouter = Router();
  // Latest stage per patient, reused until the chart snapshot changes
  const stages = new Map<string, { key: string; stage: StageAssessment }>();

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

  sidebarRouter.post('/patients/:patientId/view', async (req, res) => {
    const parsed = nurseContextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nurse context', details: parsed.error.flatten() });
      return;
    }
    const { patientId } = req.params;
    try {
      const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(patientId), ehrClient.getPractitioners()]);
      const snapshot = toSnapshot(chart, practitioners);
      const key = JSON.stringify(snapshot);
      const cached = stages.get(patientId);
      const stage = cached?.key === key ? cached.stage : await assessDischargeStage(model, snapshot);
      stages.set(patientId, { key, stage });
      const components = await composeView(model, snapshot, stage, parsed.data);
      res.json(sidebarViewSchema.parse({ patientId, context: parsed.data, stage, components, generatedAt: new Date().toISOString() }));
    } catch (error) {
      if (!(error instanceof EhrNotFoundError)) throw error;
      res.status(404).json({ error: 'Patient not found' });
    }
  });

  return sidebarRouter;
}
