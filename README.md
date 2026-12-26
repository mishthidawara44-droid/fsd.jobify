# Jobify Full-Stack (Backend + Frontend + MongoDB)

## Structure
- `server.js` — Express server serving REST API (`/api/jobs`, `/api/jobs/stats`, `/api/health`) and frontend (`public/`)
- `config/db.js` — MongoDB connection helper via Mongoose
- `config/custom-sources.json` — ATS sources (Greenhouse / Stripe, Lever / Palantir, Ashby / Linear)
- `models/Job.js` — Mongoose schema & indexes for jobs
- `routes/jobs.js` — Paginated search/filter & stats endpoints
- `scripts/sync-official-jobs.js` — Fetches and upserts jobs into MongoDB from Greenhouse, Lever, and Ashby
- `public/index.html`, `public/styles/theme.css`, `public/js/app.js` — Frontend UI with light/dark theme toggle

## Quick Start
1. Copy `.env.example` to `.env` and ensure MongoDB is running.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Sync jobs from official ATS boards:
   ```bash
   npm run sync:official
   ```
4. Start the full-stack server:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000`.
