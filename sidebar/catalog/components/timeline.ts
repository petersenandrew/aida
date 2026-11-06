import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const timeline = z.object({
  type: z.literal('timeline'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({
    at: z.string().describe('ISO time, e.g. "2026-10-18T17:00:00".'),
    text: z.string(),
    status: z.enum(['overdue', 'due', 'done', 'info']),
    changed: z.boolean().optional(),
    sources,
  })),
}).describe('Timed events in order, such as medications due or recently given.');
