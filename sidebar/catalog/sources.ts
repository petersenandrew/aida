import { z } from 'zod';

// Every fact a card shows cites the snapshot records it came from, so the sidebar can link to them.
// The first id is the record the component links the fact to.
export const sources = z.array(z.string()).describe('The "id" of each snapshot record that directly states this, most direct first, e.g. ["obs-1-041"]. Usually one; every fact needs at least one.');
