# Aida EHR Demo

This repository contains the Aida EHR and sidebar demo application.

## Requirements

- Node.js 22.5 or newer
- npm

Check your Node version before starting:

```cmd
node --version
```

## First run on a new computer

From the repository root, run:

```cmd
npm ci
copy .env.example .env
npm run seed
npm run dev
```

Then open <http://localhost:5173>.

The `.env` file is required for the patient API. Keep it at the repository
root, next to `package.json`; do not put it inside `server/` or `web/`.

The `seed` step creates `ehr/data/ehr.db` from the committed seed files. The
database is a generated local file and is intentionally excluded from Git; do
not commit it.

### Configure the local token

Open `.env` and use the same value for both token settings:

```env
PORT=3001
EHR_API_TOKEN=local-demo-token
EHR_PRACTITIONER_ID=nurse-a
VITE_EHR_API_TOKEN=local-demo-token
```

The token is only for the local demo. Do not commit `.env`.

## Windows Command Prompt

The commands above are intended for Windows Command Prompt (`cmd.exe`). Open
Command Prompt, change to the repository root, and run them there. If you use
PowerShell instead, the equivalent commands may differ.

## Verify the app

While the app is running, these endpoints should respond:

```cmd
curl http://localhost:5173
curl http://localhost:3001/api/ehr/health
```

The health endpoint should return:

```json
{"side":"ehr","ok":true}
```

## Troubleshooting a blank page

1. Confirm the database was created:

   ```cmd
   if exist ehr\data\ehr.db (echo Database found) else (echo Database missing)
   ```

   If it reports `Database missing`, run `npm run seed`.

2. Confirm `.env` exists and contains both `EHR_API_TOKEN` and
   `VITE_EHR_API_TOKEN` with the same value.

3. Stop and restart `npm run dev` after changing `.env`.

4. Check the terminal running the dev server for errors. The frontend runs on
   port `5173`; the API runs on port `3001`.

## Useful commands

```cmd
# Rebuild the local database from seed data
npm run seed

# Run the TypeScript type check
npm run typecheck

# Build the frontend
npm run build
```
