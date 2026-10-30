import { z } from 'zod';

// Every fact a component shows cites the snapshot records it came from, so the sidebar can link to them.
export const sources = z.array(z.string()).describe('The "id" of each snapshot record that directly states this, e.g. ["obs-1-041"]. Usually one or two; every fact needs at least one.');
