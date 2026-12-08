# BriefReady — integrated full-stack app

BriefReady keeps its existing single-page interface and deterministic brief-analysis workflow, now connected to the Express + SQLite backend.

## Requirements
- Node.js 20 or newer
- Python is not needed at runtime

## 1. Backend setup (Windows PowerShell)
Open a terminal in `backend`:

```powershell
Copy-Item .env.example .env
notepad .env
```

Set a unique `JWT_SECRET` with at least 32 characters. Example for local development only:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5500,http://127.0.0.1:5500
JWT_SECRET=replace_this_with_a_long_random_secret_at_least_32_chars
DB_FILE=./data/briefready.sqlite
NODE_ENV=development
```

Then install and start:

```powershell
npm.cmd install
npm.cmd run dev
```

Check `http://localhost:4000/api/health`.

## 2. Frontend setup
Open a second terminal in `frontend` and serve `index.html` using VS Code Live Server. Open the URL it shows (normally `http://127.0.0.1:5500` or `http://localhost:5500`). Do not open the HTML as a `file://` URL.

The frontend loads `api-client.js` automatically. Authentication uses the backend, and analyzed briefs plus edits to the brief, checklist, client questions and reply state are persisted in SQLite. The Dashboard lists saved briefs and supports opening and deleting them.

## 3. End-to-end smoke test
1. Create an account in the UI.
2. Log out and log in again with the same account.
3. Create a new analysis and open Project Brief.
4. Edit a section and tick a checklist item.
5. Return to Dashboard; the saved brief should appear.
6. Refresh the browser, log in again, and open the saved brief.
7. Confirm your edits remain. Delete the test brief when finished.

## API routes
- `GET /api/health`
- `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/projects`, `POST /api/projects`, `GET /api/projects/:id`, `PATCH /api/projects/:id`, `DELETE /api/projects/:id`
- `POST /api/projects/:id/validate-evidence`

## Honest feature notes
The analyzer, readiness scoring, question generation and reply resolver are deterministic client-side JavaScript rules. They are not an external generative-AI integration. The backend stores their outputs and validates quote evidence; it does not call an AI provider.

For public deployment, use HTTPS, a strong secret in hosting environment variables, a persistent database volume, backups, and a production database appropriate for the hosting architecture. Do not commit `.env` or database files.
