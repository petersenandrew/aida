import { createHash } from 'node:crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { nurseContextSchema, type NurseContext, type PatientChart } from '@app/contracts';
import { moduleResponseSchema, sidebarViewSchema, viewRequestSchema, type ChartSource, type DebugStep, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { composeModule, composeView } from './composeView';
import { debugEnabled, emit, record, subscribe, traced } from './debug';
import { assessDischargeStage } from './dischargeStage';
import { EhrNotFoundError, ehrClient } from './ehrClient';
import type { SidebarModels } from './model';
import { findModule, moduleInfo, type ModuleContext } from './modules';
import { toSnapshot } from './snapshot';
import { chartSources, resolveSources } from './sources';

const moduleRequestSchema = z.object({ context: nurseContextSchema });
type Built = { key: string; stage: StageAssessment; components: UiComponent[]; sources: Record<string, ChartSource>; generatedAt: string };

const placeOf = (context: NurseContext) => [context.activity, context.subtab].filter(Boolean).join(' / ');

export function createSidebarRouter(models: SidebarModels) {
  const sidebarRouter = Router();
  // Latest stage per patient, reused until the chart snapshot changes
  const stages = new Map<string, { key: string; stage: StageAssessment }>();
  // Composed views per patient, tab and removed modules, reused while the chart and the stage they were built from are unchanged
  const views = new Map<string, Built>();
  // Single modules per patient (and tab, for model-written ones, which depend on it), reused the same way
  const singles = new Map<string, Built>();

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

  // Live progress for the sidebar's debug panel, one JSON event per line. 404 tells the panel debug is off.
  sidebarRouter.get('/debug/events', (req, res) => {
    if (!debugEnabled) {
      res.status(404).json({ error: 'Debug is off' });
      return;
    }
    res.set({ 'content-type': 'application/x-ndjson', 'cache-control': 'no-cache' });
    res.flushHeaders();
    const send = (event: object) => res.write(`${JSON.stringify(event)}\n`);
    send({ at: new Date().toISOString(), source: 'server', kind: 'info', message: `Connected · stage model ${models.stage.id} · compose model ${models.compose.id}` });
    const unsubscribe = subscribe(send);
    req.on('close', unsubscribe);
  });

  let requestCount = 0;

  // The work both routes share: the request's bookkeeping, the chart, and the discharge stage.
  // run() answers the request with its result, or with the error the way the sidebar expects.
  function handle(res: Response, patientId: string, what: string, refresh: boolean, run: (job: Job) => Promise<object>) {
    const steps: DebugStep[] = [];
    const label = `${patientId} ${what}`;
    const requestId = `r${++requestCount}`;
    const started = performance.now();
    // The sidebar drops a request when the nurse switches tabs first; stop its model calls too
    const cancel = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) cancel.abort();
    });
    const job: Job = { steps, label, refresh, load: async (context) => {
      emit({ patientId, kind: 'start', step: `${requestId}:chart`, message: 'Fetching chart from EHR' });
      const [chart, practitioners] = await Promise.all([ehrClient.getPatientChart(patientId), ehrClient.getPractitioners()]);
      const snapshot = toSnapshot(chart, practitioners);
      const key = JSON.stringify(snapshot);
      emit({ patientId, kind: 'done', step: `${requestId}:chart`, message: `Chart fetched · snapshot ${key.length.toLocaleString()} chars` });
      const cached = stages.get(patientId);
      let stage: StageAssessment;
      if (!refresh && cached?.key === key) {
        stage = cached.stage;
        record(steps, label, { task: 'discharge-stage', model: models.stage.id, cached: true, ms: 0, output: stage });
        emit({ patientId, kind: 'info', message: `discharge-stage reused from cache (chart unchanged): ${stage.stage}` });
      } else {
        stage = await assessDischargeStage(traced(models.stage, steps, label, patientId, requestId, cancel.signal), snapshot);
      }
      stages.set(patientId, { key, stage });
      const ctx: ModuleContext = { snapshot, stage, context, warnings: [] };
      return { chart, key, chartVersion: createHash('sha1').update(key).digest('hex').slice(0, 12), stage, ctx, model: traced(models.compose, steps, label, patientId, requestId, cancel.signal) };
    } };
    emit({ patientId, kind: 'info', message: `Request ${requestId} for ${what}${refresh ? ' (refresh)' : ''}` });
    run(job).then((body) => {
      res.json({ ...body, debug: debugEnabled ? steps : undefined });
      emit({ patientId, kind: 'info', message: `Sent ${what} · ${Math.round(performance.now() - started)} ms total` });
    }).catch((error) => {
      if (error instanceof EhrNotFoundError) {
        res.status(404).json({ error: 'Patient not found' });
        return;
      }
      if (cancel.signal.aborted) {
        emit({ patientId, kind: 'info', message: `Request ${requestId} cancelled by the sidebar` });
        return;
      }
      // traced already logged model failures; send the steps so the debug panel can show them
      if (!steps.some((step) => step.error)) console.error(error);
      const message = error instanceof Error ? error.message : 'Sidebar request failed';
      // Uses the chart step so it also ends that spinner when the EHR fetch is what failed
      emit({ patientId, kind: 'error', step: `${requestId}:chart`, message: `Request failed: ${message}` });
      res.status(502).json({ error: message, debug: debugEnabled ? steps : undefined });
    });
  }

  // Validates citations, and logs them and the modules' warnings to the terminal and debug panel
  function finish(job: Job, patientId: string, ctx: ModuleContext, chart: PatientChart, composed: UiComponent[]) {
    const { components, sources, invalid, unsourced } = resolveSources(composed, chartSources(chart));
    const problems = [...ctx.warnings, ...(invalid.length || unsourced ? [`Citations: ${unsourced} item(s) without a valid source${invalid.length ? `; ids not in the chart: ${invalid.join(', ')}` : ''}`] : [])];
    for (const message of problems) {
      console.log(`[${job.label}] ${message}`);
      emit({ patientId, kind: 'error', message });
    }
    return { components, sources, generatedAt: new Date().toISOString() };
  }

  sidebarRouter.post('/patients/:patientId/view', (req, res) => {
    const parsed = viewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid view request', details: parsed.error.flatten() });
      return;
    }
    const { patientId } = req.params;
    const { context, hidden } = parsed.data;
    // ?refresh=true is the sidebar's refresh button: skip the caches and ask the models again
    handle(res, patientId, placeOf(context), req.query.refresh === 'true', async (job) => {
      const { chart, key, chartVersion, stage, ctx, model } = await job.load(context);
      const viewKey = JSON.stringify([patientId, context.activity, context.subtab, [...hidden].sort()]);
      const cached = views.get(viewKey);
      // A view built from an older stage (e.g. after a refresh on another tab) is stale even if the chart isn't
      let view: Built;
      if (!job.refresh && cached?.key === key && cached.stage === stage) {
        view = cached;
        record(job.steps, job.label, { task: 'compose-view', model: model.id, cached: true, ms: 0, output: { components: view.components } });
        emit({ patientId, kind: 'info', message: 'compose-view reused from cache (chart and stage unchanged)' });
      } else {
        view = { key, stage, ...finish(job, patientId, ctx, chart, await composeView(model, ctx, hidden)) };
        views.set(viewKey, view);
      }
      return sidebarViewSchema.parse({ patientId, context, stage, components: view.components, sources: view.sources, chartVersion, availableModules: moduleInfo(ctx), generatedAt: view.generatedAt });
    });
  });

  sidebarRouter.post('/patients/:patientId/modules/:moduleId', (req, res) => {
    const parsed = moduleRequestSchema.safeParse(req.body);
    const module = findModule(req.params.moduleId);
    if (!parsed.success || !module) {
      res.status(parsed.success ? 404 : 400).json({ error: parsed.success ? `No module ${req.params.moduleId}` : 'Invalid module request' });
      return;
    }
    const { patientId } = req.params;
    const { context } = parsed.data;
    handle(res, patientId, `module ${module.id}`, req.query.refresh === 'true', async (job) => {
      const { chart, key, chartVersion, stage, ctx, model } = await job.load(context);
      // Rule-built modules read the same on every tab, so a locked one looks the same everywhere
      const singleKey = JSON.stringify([patientId, module.id, module.ai ? [context.activity, context.subtab] : null]);
      const cached = singles.get(singleKey);
      let built: Built;
      if (!job.refresh && cached?.key === key && cached.stage === stage) built = cached;
      else {
        const component = await composeModule(model, ctx, module);
        built = { key, stage, ...finish(job, patientId, ctx, chart, component ? [component] : []) };
        singles.set(singleKey, built);
      }
      return moduleResponseSchema.parse({ patientId, module: module.id, component: built.components[0] ?? null, sources: built.sources, chartVersion, generatedAt: built.generatedAt });
    });
  });

  return sidebarRouter;
}

type Job = {
  steps: DebugStep[];
  label: string;
  refresh: boolean;
  load: (context: NurseContext) => Promise<{ chart: PatientChart; key: string; chartVersion: string; stage: StageAssessment; ctx: ModuleContext; model: ReturnType<typeof traced> }>;
};
