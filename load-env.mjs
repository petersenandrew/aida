// Loads the repo's .env for the dev servers, which run in watch mode. Not --env-file: with it Node
// also watches the folder .env is in, the repo root, so every git commit restarted the servers and
// cleared the sidebar server's caches. Values already set in the shell win, as with --env-file.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(file)) process.loadEnvFile(file);
