import { z } from 'zod';

export const alerts = z.object({
  type: z.literal('alerts'),
  title: z.string(),
  items: z.array(z.object({ text: z.string(), severity: z.enum(['high', 'medium', 'low']) })),
}).describe('Safety concerns ranked by severity, such as abnormal results, allergies relevant to the open activity, or isolation.');
