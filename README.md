# LeadDesk

A small lead manager. A public enquiry form saves leads; staff log in to an admin area to search, filter, change status and export them. Built with **React (Vite) + Node/Express + MongoDB**. In production Express serves the built React app, so it deploys as one service on one origin (no CORS, simple cookies).

- Live app: `https://leaddesk-1-az63.onrender.com`
- Admin: `https://leaddesk-1-az63.onrender.com/admin` (test password sent in the email, not in this repo)

## What it does

- Public form: name, email, 10-digit Indian phone, company, budget, message.
- Validation in the browser **and** on the server (Zod). The server rejects bad data even if the form is skipped.
- Duplicate protection: same email or phone within 24 hours updates the existing lead.
- Spam protection: hidden honeypot field plus 5 submissions per IP per hour (counters stored in MongoDB).
- Admin: password login from an environment variable, signed `httpOnly` cookie. Newest-first list, search (name/email/phone), budget and status filters, status changes with a timestamp history, CSV export of the current filter.
- Qualified-lead webhook with retries, plus a protected daily summary endpoint (see `OPERATIONS.md`).

## Run it locally

Needs Node 20+ and a MongoDB database (a free MongoDB Atlas cluster works).

```bash
git clone <repo> && cd leaddesk
cp .env.example server/.env        # then fill in the values
npm install --prefix server
npm install --prefix client

npm run dev:server                 # terminal 1: API on http://localhost:5000
npm run dev:client                 # terminal 2: React on http://localhost:5173
```

Open http://localhost:5173. Production-style run on one port: `npm run build && npm start`, then http://localhost:5000.

## Environment variables (names only)

| Name | Purpose |
|------|---------|
| `MONGODB_URI` | MongoDB connection string |
| `ADMIN_PASSWORD` | Password for the admin login |
| `SESSION_SECRET` | Long random string (16+ characters) that signs the session cookie. Generate: `openssl rand -hex 32` |
| `CRON_SECRET` | Secret expected in the `x-cron-secret` header of `/api/cron/daily` |
| `WEBHOOK_URL` | Where qualified leads are POSTed (optional; empty disables the webhook) |
| `NODE_ENV` | `production` on the host (turns on secure cookies) |
| `PORT` | Set by the host; defaults to 5000 |

## Tests

```bash
npm test
```

Vitest + Supertest, using an in-memory MongoDB (the first run downloads a MongoDB binary). The suite covers validation, the 24-hour duplicate rule, the rate limit, the honeypot, admin auth, status history, CSV export, the webhook retries and the daily summary.

## Deploy (Render)

1. Push to GitHub, then create a Render **Web Service** from the repo.
2. Build command: `npm run build`. Start command: `npm start`.
3. Add the environment variables above (`NODE_ENV=production`).
4. In MongoDB Atlas, Network Access, allow `0.0.0.0/0` (Render's IPs change).
5. Check `/api/health` returns `{"ok":true,"db":"up"}`.

The free plan sleeps when idle, so the first request can take about 50 seconds.

## API

| Method and path | Auth | Purpose |
|-----------------|------|---------|
| `POST /api/leads` | none (rate limited) | Submit an enquiry |
| `POST /api/admin/login`, `/logout` | | Start or end a session |
| `GET /api/admin/leads?search=&budget=&status=&page=` | session | List, search, filter |
| `PATCH /api/admin/leads/:id/status` | session | Change status (history is appended) |
| `POST /api/admin/leads/:id/webhook/retry` | session | Retry a failed webhook |
| `GET /api/admin/export?search=&budget=&status=` | session | CSV of the filtered list |
| `GET /api/cron/daily` | `x-cron-secret` header | Yesterday's counts by status and budget (India time) |
| `GET /api/health` | none | App and database check |

## Decisions worth knowing

- **24-hour window** is measured from the lead's last submission. Two requests arriving at the exact same instant could in theory both create a lead; a unique key or transaction would close that gap.
- **Rate limit** is a fixed one-hour window per IP, so a burst across an hour boundary can pass up to 10. It is stored in MongoDB because memory is not shared between instances or restarts.
- The public form replies identically for new, duplicate and bot submissions, so nobody can discover which emails we hold.
- Admin login is also limited (10 tries per 15 minutes per IP) and compares passwords in constant time.
- A status change and its history entry are written in one atomic update; a webhook is sent only when the status really changes to "qualified", and never blocks the staff member.

## Part 3 - Bug hunt

See [BUGHUNT.md](BUGHUNT.md).

## Part 4 - Design question

**What breaks first: admin search and export.** Search is a case-insensitive regex over name, email and phone, which cannot use an index, so every search scans the whole collection. At 50,000 leads a day that is about 1.5 million documents a month. The CSV export and the "count" for page numbers scan too, and 20 staff doing this together would starve the public form of database capacity.

**What I would change:**
1. Search on lowercase fields with anchored prefix matches that use indexes, or move to Atlas Search.
2. Cursor pagination on `(createdAt, _id)` and compound indexes for each filter.
3. Run exports as background jobs that write a file and send a link.
4. Move webhooks to a real queue, and rate-limit counters to Redis.
5. Add a version number to each lead so two staff editing it get a conflict message instead of overwriting each other.
6. Archive old leads.

## What I would improve with 2 more days

- A unique-key or transaction approach so the duplicate rule is race-proof.
- A real session store with logout-everywhere, and individual staff accounts with roles instead of one shared password.
- Cursor pagination and prefix search from Part 4, with a load test to prove it.
- Browser end-to-end tests (Playwright) and CI that runs the suite on every push.
- Error monitoring (Sentry), structured logs, and an email or Slack alert when a webhook fails for good.
- Optional webhook signing so the receiver can verify messages came from LeadDesk.

## Parts built with AI help

The code, tests and documentation in this repository were generated with **Claude (Anthropic's AI assistant)** from the assessment brief: the Express server, Mongoose models, validation, duplicate/rate-limit/webhook/cron logic, the React client, the test suite, `BUGHUNT.md`, `OPERATIONS.md` and this README. I reviewed the code, ran it, and can explain each part. I handled setting up MongoDB Atlas and Render, the environment variables and the deployment myself.
