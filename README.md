# CardDeals LK — MVP Prototype

A mobile-responsive Sri Lankan bank-card promotions finder prototype.

## Current features
- Offer search across merchant, bank, category and location fields
- Category filtering (Hotels, Grocery, Dining, Shopping)
- Bank dropdown filtering
- Highest-discount sorting
- Demo offer cards

> All offers in this version are illustrative demo data, not verified active promotions.

## Run locally
Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy
1. Push this folder to a GitHub repository.
2. Import the repository into Vercel.
3. Deploy with the default Next.js settings.

## Roadmap
- Supabase database and admin moderation
- Bank promotion source registry
- AI offer extraction from permitted text, PDFs and images
- Duplicate detection and expiry validation
- Offer source links and confidence status
- Scheduled collection and expiry checks
- Saved cards and user alerts
