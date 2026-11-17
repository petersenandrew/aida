import { z } from 'zod';
import { card, item } from '../module';

export const checklist = card('checklist', {
  items: z.array(item({
    title: z.string().describe('One clear task, as charted.'),
    done: z.boolean(),
  })).min(1),
}).describe('Checklist: tasks from chart.dischargeChecklist, each citing exactly its own task id. Ticking one writes to the EHR checklist, so use it for nothing else.');
