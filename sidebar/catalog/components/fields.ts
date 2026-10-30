import { z } from 'zod';

export const fields = z.object({
  type: z.literal('fields'),
  title: z.string(),
  items: z.array(z.object({ label: z.string(), value: z.string() })),
}).describe('Label/value rows for reference facts, such as allergies, code status or an order list.');
