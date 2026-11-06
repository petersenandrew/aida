import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const metrics = z.object({
  type: z.literal('metrics'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({ label: z.string(), value: z.string().min(1).describe('Value with unit, e.g. "98 bpm".'), abnormal: z.boolean(), caption: z.string().optional().describe('e.g. the time, or "was 118/64".'), sources })).max(6),
}).describe('Up to six headline numbers drawn as squares two to a row, such as latest vitals or key labs.');
