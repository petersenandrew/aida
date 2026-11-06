import { z } from 'zod';
import { moduleField } from '../module';
import { sources } from '../sources';

export const metrics = z.object({
  type: z.literal('metrics'),
  module: moduleField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), value: z.string().min(1).describe('Value with unit, e.g. "98 bpm".'), abnormal: z.boolean(), sources })).max(4),
}).describe('A row of up to four headline numbers, such as latest vitals or key labs.');
