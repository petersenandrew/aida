import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import type { NurseContext } from '@app/contracts';
import type { Workflow } from '@app/contracts/sidebar';
import { composeView, viewReplayKeys } from '../src/composeView';
import { ruleBasedStage } from '../src/dischargeStage';
import { ehrClient } from '../src/ehrClient';
import { createModelClient, recordingsFile, type ModelClient, type Recording } from '../src/model';
import type { ModuleContext } from '../src/modules';
import { toSnapshot } from '../src/snapshot';
import { chartSources } from '../src/sources';

// Records the compose model's answer for each view below, for the stub and demo to replay (model.ts).
// Needs the EHR server running and SIDEBAR_SERVER_COMPOSE_MODEL set to a real model. Views are
// recorded at the stage the rules detect, the one the stub and demo compose for on first load.
// Each patient is moved through every stage of their stay and left at the first one.
const patients = [{ id: 'anne', stages: 4 }];
// anySubtab: recorded under the tab alone, so it replays on every subtab of that tab
const views: { workflow: Workflow; tab: NurseContext; anySubtab: boolean }[] = [
  { workflow: 'overview', tab: { activity: 'Summary', subtab: 'Overview' }, anySubtab: true },
  { workflow: 'discharge', tab: { activity: 'Navigators', subtab: 'Discharge' }, anySubtab: false },
];

const modelId = process.env.SIDEBAR_SERVER_COMPOSE_MODEL ?? 'stub';
if (['stub', 'demo'].includes(modelId)) throw new Error('Set SIDEBAR_SERVER_COMPOSE_MODEL to a real model to record its answers');
const model = createModelClient(modelId);
const recordings: Record<string, Recording> = existsSync(recordingsFile) ? JSON.parse(readFileSync(recordingsFile, 'utf8')) : {};
const practitioners = await ehrClient.getPractitioners();

for (const { id: patientId, stages } of patients) for (let stage = 0; stage < stages; stage++) {
  await ehrClient.setPatientStage(patientId, stage);
  const chart = await ehrClient.getPatientChart(patientId);
  const snapshot = toSnapshot(chart, practitioners);
  for (const { workflow, tab, anySubtab } of views) {
    const ctx: ModuleContext = { snapshot, stage: ruleBasedStage(snapshot), workflow, tab, known: new Set(chartSources(chart).keys()), warnings: [] };
    const keys = viewReplayKeys(ctx);
    const key = anySubtab ? keys.at(-1)! : keys[0];
    // Keeps the compose-view answer as the model gave it; replays are checked like a live answer
    let object: unknown;
    const recording: ModelClient = {
      id: model.id,
      generateObject: async (request) => {
        const result = await model.generateObject(request);
        if (request.task === 'compose-view') object = result.object;
        return result;
      },
    };
    const cards = await composeView(recording, ctx, [], []);
    if (!object) {
      console.error(`${key}: no answer from ${model.id}; not recorded. ${ctx.warnings.join('; ')}`);
      continue;
    }
    recordings[key] = { model: model.id, recordedAt: new Date().toISOString(), object };
    console.log(`${key}: ${cards.map((card) => card.title).join(', ')}${ctx.warnings.length ? `\n  ${ctx.warnings.join('\n  ')}` : ''}`);
  }
}

for (const { id } of patients) await ehrClient.setPatientStage(id, 0);
mkdirSync(path.dirname(recordingsFile), { recursive: true });
const sorted = Object.fromEntries(Object.entries(recordings).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(recordingsFile, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`Saved ${Object.keys(sorted).length} recorded view(s) to ${path.relative(process.cwd(), recordingsFile)}`);
