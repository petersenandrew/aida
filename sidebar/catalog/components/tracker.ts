import { z } from 'zod';
import { card, item } from '../module';

export const tracker = card('tracker', {
  items: z.array(item({
    label: z.string().describe('The step, e.g. "Med rec".'),
    status: z.enum(['completed', 'in-progress', 'pending']).describe('The documented state; never inferred from the date or stage.'),
    statusLabel: z.string().optional().describe('e.g. "Completed", "Started", "Not started".'),
    date: z.string().optional().describe('When it happened, copied from the record. Leave out when not charted.'),
  })).min(2),
}).describe('Tracker: steps, events or documented changes in a meaningful order along a horizontal line, such as discharge milestones. Use info for standalone statuses and checklist for tasks.');
