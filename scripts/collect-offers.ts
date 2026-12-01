
import fs from 'node:fs';
import crypto from 'node:crypto';
import OpenAI from 'openai';
import { createClient } from '@supabase/supabase-js';
import type { Offer } from '../lib/offer-types';

type Source = {
  bank: string;
  url: string;
  enabled: boolean;
  note?: string;
};

const sources = (
  JSON.parse(
    fs.readFileSync(
      new URL('./bank-sources.json', import.meta.url),
      'utf8'
    )
  ) as { sources: Source[] }
).sources.filter((s) => s.enabled);

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;

const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing Supabase environment variables.');
}

const db = createClient(supabaseUrl, supabaseKey);

const MAX_PAGES = 100;

function hash(s: string) {
  return crypto
    .createHash('sha256')
    .update(s.toLowerCase().replace(/\s+/g, ' ').trim())
    .digest('hex');
}

function stripHtml(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function pageUrl(baseUrl: string, page: number) {
  const url = new URL(baseUrl);

  if (page > 1) {
    url.searchParams.set('page', String(page));
  } else {
    url.searchParams.delete('page');
  }

  return url.toString();
}

// Crawl all listing pages
async function crawlPages(source: Source) {
  const pages: { url: string; text: string }[] = [];
  const seenPages = new Set<string>();

  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = pageUrl(source.url, page);

    console.log(`Fetching ${source.bank} page ${page}: ${url}`);

    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'CardDealsLK offer collector/0.1 (source monitoring)'
        },
        signal: AbortSignal.timeout(25000)
      });

      if (!res.ok) {
        console.log(`Page ${page} returned HTTP ${res.status}. Stopping.`);
        break;
      }

      const html = await res.text();
      const text = stripHtml(html);

      if (!text || text.length < 100) {
        console.log(`Page ${page} is empty. Stopping.`);
        break;
      }

      // Detect repeated pages (e.g. last page or invalid pagination)
      const pageHash = hash(text);

      if (seenPages.has(pageHash)) {
        console.log(`Repeated page detected at page ${page}. Stopping.`);
        break;
      }

      seenPages.add(pageHash);
      pages.push({ url, text });

      console.log(`Page ${page} collected (${text.length} characters)`);

      // Be polite to the source website
      await new Promise((resolve) => setTimeout(resolve, 400));
    } catch (err) {
      console.error(`Failed to fetch page ${page}:`, err);
      break;
    }
  }

  console.log(`${source.bank}: ${pages.length} pages collected.`);
  return pages;
}

// AI extraction
async function extract(
  bank: string,
  url: string,
  pageText: string
): Promise<Offer[]> {
  if (!openai) {
    throw new Error('OPENAI_API_KEY is not set.');
  }

  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'Extract only bank-card promotions explicitly present in the source text. Do not invent details. Unknown dates must be null. Return JSON {"offers":[]} where each offer has merchant, category, discount_text, summary, card_types (array), valid_from (YYYY-MM-DD or null), valid_until (YYYY-MM-DD or null), terms, source_title. Use category among Hotels, Grocery, Dining, Shopping, Travel, Entertainment, Wellness, Fuel, Other. Keep discount_text exactly as supported by source. Exclude unrelated bank content.'
      },
      {
        role: 'user',
        content: `Bank: ${bank}
Source URL: ${url}
Source text:
${pageText.slice(0, 30000)}`
      }
    ]
  });

  const parsed = JSON.parse(
    response.choices[0]?.message?.content || '{"offers":[]}'
  ) as {
    offers: Omit<
      Offer,
      | 'bank'
      | 'source_url'
      | 'source_checked_at'
      | 'fingerprint'
      | 'status'
    >[];
  };

  return (parsed.offers || []).map((o) => ({
    ...o,
    bank,
    source_url: url,
    source_checked_at: new Date().toISOString(),
    status: 'needs_review' as const,
    // Use the base bank URL to avoid duplicates across listing pages
    fingerprint: hash(
      `${bank}|${o.merchant}|${o.discount_text}|${source.url}`
    )
  }));
}

async function main() {
  if (!sources.length) {
    console.log('No enabled bank sources.');
    return;
  }

  let total = 0;

  for (const source of sources) {
    try {
      console.log(`\n===== ${source.bank} =====`);

      // 1. Crawl all listing pages
      const pages = await crawlPages(source);

      // 2. Extract offers from every collected page
      for (const page of pages) {
        console.log(`AI processing: ${page.url}`);

        const offers = await extract(
          source.bank,
          page.url,
          page.text
        );

        console.log(`AI extracted ${offers.length} offers`);

        // 3. Save to Supabase
        if (offers.length > 0) {
          const { error } = await db
            .from('offers')
            .upsert(offers, { onConflict: 'fingerprint' });

          if (error) throw error;

          total += offers.length;
          console.log(`Saved ${offers.length} offers.`);
        }
      }

      console.log(`${source.bank} collection completed.`);
    } catch (err) {
      console.error(`Source failed: ${source.bank}`, err);
    }
  }

  console.log(`\nCollector finished. ${total} offers processed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
