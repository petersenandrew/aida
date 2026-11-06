import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

export const alerts = z.object({
  type: z.literal('alerts'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  items: z.array(z.object({ text: z.string(), severity: z.enum(['high', 'medium', 'low']), sources })),
}).describe('Safety concerns ranked by severity, such as abnormal results, allergies relevant to the open activity, or isolation.');
