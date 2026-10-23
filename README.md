# Aida EHR Demo

This repository contains the Aida EHR and sidebar demo application.

## Requirements

- Node.js 22.5 or newer
- npm

Check your Node version before starting:

```powershell
node --version
```

## First run on a new computer

From the repository root, run:

```powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run seed
npm.cmd run dev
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

## Windows PowerShell note

On some Windows installations, PowerShell blocks `npm.ps1`. In that case use
`npm.cmd` as shown above instead of `npm`.

Alternatively, enable locally trusted PowerShell scripts for your user:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

## Verify the app

While the app is running, these endpoints should respond:

```powershell
Invoke-WebRequest http://localhost:5173
Invoke-WebRequest http://localhost:3001/api/ehr/health
```

The health endpoint should return:

```json
{"side":"ehr","ok":true}
```

## Troubleshooting a blank page

1. Confirm the database was created:

   ```powershell
   Test-Path .\ehr\data\ehr.db
   ```

   If it returns `False`, run `npm.cmd run seed`.

2. Confirm `.env` exists and contains both `EHR_API_TOKEN` and
   `VITE_EHR_API_TOKEN` with the same value.

3. Stop and restart `npm.cmd run dev` after changing `.env`.

4. Check the terminal running the dev server for errors. The frontend runs on
   port `5173`; the API runs on port `3001`.

## Useful commands

```powershell
# Rebuild the local database from seed data
npm.cmd run seed

# Run the TypeScript type check
npm.cmd run typecheck

# Build the frontend
npm.cmd run build
```
