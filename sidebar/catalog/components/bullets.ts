import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const bullets = z.object({
  type: z.literal('bullets'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({
    text: z.string().describe('One short line.'),
    // Where it came from and when, e.g. "Case management · 10/31 08:30"
    detail: z.string().optional(),
    tone: z.enum(['info', 'warning', 'critical']),
    changed: z.boolean().optional(),
    sources,
  })),
}).describe('Short lines summarizing the chart, each stamped with where and when it came from, such as the plan from the latest notes or what is holding up discharge.');
