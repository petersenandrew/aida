import { z } from 'zod';
import { moduleField } from '../module';
import { sources } from '../sources';

export const trend = z.object({
  type: z.literal('trend'),
  module: moduleField,
  title: z.string(),
  series: z.array(z.object({
    label: z.string(),
    unit: z.string(),
    // Normal range, shaded behind the line
    low: z.number(),
    high: z.number(),
    points: z.array(z.object({ at: z.string(), value: z.number() })),
    sources,
  })),
}).describe('Small line charts of values over time against their normal range, such as heart rate or potassium.');
