import { z } from 'zod';
import { moduleField } from '../module';
import { sources } from '../sources';

export const fields = z.object({
  type: z.literal('fields'),
  module: moduleField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), value: z.string(), sources })),
}).describe('Label/value rows for reference facts, such as allergies, code status or an order list.');
