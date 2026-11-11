import { z } from 'zod';
import { card, item } from '../module';

export const metricGrid = card('metricGrid', {
  items: z.array(item({
    label: z.string().describe('e.g. "Heart rate".'),
    value: z.string().min(1).describe('The number or state, without the unit, e.g. "78" or "Room air".'),
    unit: z.string().optional().describe('e.g. "bpm", "°C", "%".'),
    abnormal: z.boolean(),
    // When it was measured, from the reading the tile cites
    at: z.string().optional().describe('Set by the server; leave out.'),
    // Earlier readings and the normal range, drawn when the tile is expanded
    trend: z.object({ low: z.number(), high: z.number(), points: z.array(z.object({ at: z.string(), value: z.number() })) }).optional().describe('Set by the server; leave out.'),
  })).min(1).max(6),
}).describe('Up to six key values as tiles two to a row, such as the latest vitals or the labs being watched.');
