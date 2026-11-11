import { z } from 'zod';
import { card, item } from '../module';

export const tracker = card('tracker', {
  items: z.array(item({
    label: z.string().describe('The step, e.g. "Coordination".'),
    state: z.enum(['done', 'current', 'pending']),
    status: z.string().optional().describe('e.g. "Completed", "Started", "Not started".'),
    at: z.string().optional().describe('ISO time it happened, or is planned for.'),
    planned: z.boolean().optional().describe('true when "at" is a plan, not something that happened.'),
  })).min(2),
}).describe('Steps in order along a line, each done, current or pending, such as discharge milestones. Only for steps with a real order; use infoRow for standalone statuses and checklist for to-dos.');
