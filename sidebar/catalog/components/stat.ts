import { z } from 'zod';
import { aboutField, moduleField } from '../module';
import { sources } from '../sources';

// Drawn as a half-width square tile, two to a row, for answers a nurse wants at a glance.
export const stat = z.object({
  type: z.literal('stat'),
  module: moduleField,
  about: aboutField,
  title: z.string(),
  value: z.string().min(1).describe('The answer in a few characters, e.g. "3 / 5", "10/31" or "Room air".'),
  caption: z.string().optional().describe('One short line of context under the value.'),
  tone: z.enum(['neutral', 'good', 'warning', 'critical']),
  changed: z.boolean().optional().describe('True when it changed in the last 24 hours.'),
  sources,
}).describe('One headline answer as a small square tile, such as the target discharge date or discharge milestones done.');
