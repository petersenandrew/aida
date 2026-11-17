import { z } from 'zod';
import { card, item } from '../module';

const serverSet = 'Set by the server; leave out.';

export const metric = card('metric', {
  items: z.array(item({
    label: z.string().describe('e.g. "Heart rate".'),
    value: z.string().min(1).describe('The number or state as charted, without the unit, e.g. "78".'),
    unit: z.string().optional().describe('e.g. "bpm", "°C", "%".'),
    // From the reading the tile cites: an id for the component, when it was measured, and the
    // chart's own earlier readings for the expanded trend
    key: z.string().optional().describe(serverSet),
    date: z.string().optional().describe(serverSet),
    time: z.string().optional().describe(serverSet),
    series: z.array(z.object({ id: z.string(), value: z.string(), date: z.string(), time: z.string().optional() })).optional().describe(serverSet),
  })).min(1).max(8),
}).describe('Metric Grid: current numeric measurements as tiles two to a row, such as the latest vitals or the labs being watched. Each tile cites the one reading it shows.');
