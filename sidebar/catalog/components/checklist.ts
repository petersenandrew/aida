import { z } from 'zod';
import { moduleField } from '../module';
import { sources } from '../sources';

export const checklist = z.object({
  type: z.literal('checklist'),
  module: moduleField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), done: z.boolean(), detail: z.string().optional(), sources })),
}).describe('Items that are done or still open, such as discharge tasks or readiness criteria.');
