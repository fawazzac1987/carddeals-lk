# CardDeals LK — Backend starter (v0.3)

This update adds the database/API and scheduled AI collector foundation. Offers collected by the bot are **saved as `needs_review` by default**; the public API only returns `active` offers, preventing unverified AI extraction from appearing to users.

## 1) Create Supabase database
1. Create a project at https://supabase.com
2. Open SQL Editor and run `supabase/schema.sql`
3. In Project Settings → API, copy the Project URL and service role key. Keep the service-role key secret.

## 2) Add environment variables
For local work, copy `.env.example` to `.env.local` and fill in values. Never commit secrets.

In Vercel Project → Settings → Environment Variables, add `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the API route.
In GitHub repo → Settings → Secrets and variables → Actions, add `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `OPENAI_API_KEY`.

## 3) Configure sources
Edit `scripts/bank-sources.json`. Confirm the current official URL and page access for each bank first; then set `enabled` to `true`. Sources are disabled by default intentionally so we don't ingest guessed or stale URLs.

## 4) Collector
The GitHub Action runs daily at 01:30 UTC or manually from Actions → CardDeals offer collector → Run workflow.
The collector extracts offer details with an OpenAI model, deduplicates by fingerprint, and inserts/upserts into Supabase with `status=needs_review`. Review/approve offers in Supabase by changing status to `active` only after verifying original source and terms. Expiry dates are extracted only if explicitly present.

## API
`GET /api/offers` — active offers only.
Optional query parameters: `bank`, `category`, `q`.

## Local setup
```bash
npm install
npm run dev
```

**Important:** This is the backend foundation. The existing frontend still contains its previous demo data; the next development step is wiring the frontend to `/api/offers` and building an admin review view.
