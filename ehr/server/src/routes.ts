import { Router, type RequestHandler } from 'express';
import { checklistPatchSchema, patientStagePutSchema } from '@app/contracts';
import { createEhrRepo } from './repo.sqlite';

export const ehrRouter = Router();
const repo = createEhrRepo();
const apiToken = process.env.EHR_SERVER_API_TOKEN;
const practitionerId = process.env.EHR_SERVER_PRACTITIONER_ID ?? 'nurse-a';

const requireEhrToken: RequestHandler = (req, res, next) => {
  if (!apiToken) {
    res.status(503).json({ error: 'EHR_SERVER_API_TOKEN is not configured' });
    return;
  }
  const supplied = req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? req.header('x-ehr-api-token');
  if (!supplied || supplied !== apiToken) {
    res.status(401).json({ error: 'EHR authentication required' });
    return;
  }
  next();
};

ehrRouter.get('/health', (_req, res) => {
  res.json({ side: 'ehr', ok: true });
});

ehrRouter.use(requireEhrToken);

ehrRouter.get('/practitioners', async (_req, res) => {
  res.json(await repo.getPractitioners());
});

ehrRouter.get('/patients', async (_req, res) => {
  res.json(await repo.listPatients());
});

ehrRouter.get('/patient-lists', async (_req, res) => {
  res.json(await repo.listPatientLists());
});

// Each demo patient's discharge stage, and the stages their stay has
ehrRouter.get('/patient-stages', async (_req, res) => {
  res.json(await repo.listPatientStages());
});

// The demo's stage menu: moves the patient's chart to that stage, and answers with the stage and the
// new chart
ehrRouter.put('/patients/:patientId/stage', async (req, res) => {
  const parsed = patientStagePutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stage', details: parsed.error.flatten() });
    return;
  }
  const stage = await repo.setPatientStage(req.params.patientId, parsed.data.stage);
  if (!stage) {
    res.status(404).json({ error: 'Patient or stage not found' });
    return;
  }
  res.json({ stage, chart: await repo.getPatientChart(req.params.patientId) });
});

// The demo's Reset button
ehrRouter.post('/reset', async (_req, res) => {
  res.json(await repo.resetPatients());
});

ehrRouter.get('/patients/:patientId', async (req, res) => {
  const chart = await repo.getPatientChart(req.params.patientId);
  if (!chart) {
    res.status(404).json({ error: 'Patient not found' });
    return;
  }
  res.json(chart);
});

ehrRouter.patch('/patients/:patientId/tasks/:taskId', async (req, res) => {
  const parsed = checklistPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid checklist update', details: parsed.error.flatten() });
    return;
  }
  const task = await repo.updateTask(req.params.patientId, req.params.taskId, parsed.data.completed, practitionerId);
  if (!task) {
    res.status(404).json({ error: 'Checklist task not found' });
    return;
  }
  res.json(task);
});
