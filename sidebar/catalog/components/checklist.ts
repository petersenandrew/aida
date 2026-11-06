import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const checklist = z.object({
  type: z.literal('checklist'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), done: z.boolean(), detail: z.string().optional(), changed: z.boolean().optional(), sources })),
}).describe('Items that are done or still open, such as discharge tasks or readiness criteria.');
