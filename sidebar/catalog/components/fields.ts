import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const fields = z.object({
  type: z.literal('fields'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), value: z.string(), changed: z.boolean().optional().describe('Set by the server; leave out.'), sources })),
}).describe('Label/value rows for reference facts, such as allergies, code status or an order list.');
