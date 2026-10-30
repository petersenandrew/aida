import { Router } from 'express';
import { nurseContextSchema } from '@app/contracts';
import { sidebarViewSchema, type ChartSource, type DebugStep, type StageAssessment } from '@app/contracts/sidebar';
import type { UiComponent } from '@app/sidebar-catalog';
import { composeView } from './composeView';
import { debugEnabled, emit, record, subscribe, traced } from './debug';
import { assessDischargeStage } from './dischargeStage';
import { EhrNotFoundError, ehrClient } from './ehrClient';
import type { SidebarModels } from './model';
import { toSnapshot } from './snapshot';
import { chartSources, resolveSources } from './sources';

export function createSidebarRouter(models: SidebarModels) {
  const sidebarRouter = Router();
  // Latest stage per patient, reused until the chart snapshot changes
  const stages = new Map<string, { key: string; stage: StageAssessment }>();
  // Composed views per patient and tab, reused while the chart and the stage they were built from are unchanged
  const views = new Map<string, { key: string; stage: StageAssessment; components: UiComponent[]; sources: Record<string, ChartSource>; generatedAt: string }>();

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

  sidebarRouter.post('/patients/:patientId/view', async (req, res) => {
    const parsed = nurseContextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid nurse context', details: parsed.error.flatten() });
      return;
    }
    const { patientId } = req.params;
    // ?refresh=true is the sidebar's refresh button: skip both caches and ask the models again
    const refresh = req.query.refresh === 'true';
    const steps: DebugStep[] = [];
    const label = [patientId, parsed.data.activity, parsed.data.subtab].filter(Boolean).join(' ');
    const requestId = `r${++requestCount}`;
    const started = performance.now();
    // The sidebar drops a request when the nurse switches tabs first; stop its model calls too
    const cancel = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) cancel.abort();
    });
    emit({ patientId, kind: 'info', message: `Request ${requestId} for ${[parsed.data.activity, parsed.data.subtab].filter(Boolean).join(' / ')}${refresh ? ' (refresh)' : ''}` });
    try {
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
      const viewKey = JSON.stringify([patientId, parsed.data.activity, parsed.data.subtab]);
      const cachedView = views.get(viewKey);
      // A view built from an older stage (e.g. after a refresh on another tab) is stale even if the chart isn't
      let view: { components: UiComponent[]; sources: Record<string, ChartSource>; generatedAt: string };
      if (!refresh && cachedView?.key === key && cachedView.stage === stage) {
        view = cachedView;
        record(steps, label, { task: 'compose-view', model: models.compose.id, cached: true, ms: 0, output: { components: view.components } });
        emit({ patientId, kind: 'info', message: `compose-view reused from cache (chart and stage unchanged)` });
      } else {
        const composed = await composeView(traced(models.compose, steps, label, patientId, requestId, cancel.signal), snapshot, stage, parsed.data);
        const { components, sources, invalid, unsourced } = resolveSources(composed, chartSources(chart));
        if (invalid.length || unsourced) {
          const message = `Citations: ${unsourced} item(s) without a valid source${invalid.length ? `; ids not in the chart: ${invalid.join(', ')}` : ''}`;
          console.log(`[${label}] ${message}`);
          emit({ patientId, kind: 'error', message });
        }
        view = { components, sources, generatedAt: new Date().toISOString() };
        views.set(viewKey, { key, stage, ...view });
      }
      const { components } = view;
      const debug = debugEnabled ? steps : undefined;
      res.json(sidebarViewSchema.parse({ patientId, context: parsed.data, stage, components, sources: view.sources, generatedAt: view.generatedAt, debug }));
      emit({ patientId, kind: 'info', message: `View sent · ${stage.stage} · ${components.length} components · ${Math.round(performance.now() - started)} ms total` });
    } catch (error) {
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
    }
  });

  return sidebarRouter;
}
