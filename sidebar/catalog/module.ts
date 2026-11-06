import { z } from 'zod';

// Every component fills one module from the server's module library (sidebar/server/src/modules.ts).
// The sidebar uses it to pin, lock, hide and refresh modules.
export const moduleField = z.string().describe('The "id" of the module this component fills.');
