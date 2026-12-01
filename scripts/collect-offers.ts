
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
  throw new Error(
    'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.'
  );
}

// Diagnostic: show only the hostname and path, never the key
try {
  const parsedUrl = new URL(supabaseUrl);
  console.log(
    'Supabase endpoint:',
    parsedUrl.host,
    parsedUrl.pathname
  );
} catch {
  throw new Error('SUPABASE_URL is not a valid URL.');
}

const db = createClient(supabaseUrl, supabaseKey);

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

async function extract(
  bank: string,
  url: string,
  pageText: string
): Promise<Offer[]> {
  if (!openai) {
    throw new Error(
      'OPENAI_API_KEY is not set; collector needs AI extraction enabled.'
    );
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
    fingerprint: hash(
      `${bank}|${o.merchant}|${o.discount_text}|${url}`
    )
  }));
}

async function main() {
  if (!sources.length) {
    console.log(
      'No enabled bank sources. Add/verify official source URLs, then set enabled=true.'
    );
    return;
  }

  let total = 0;

  for (const source of sources) {
    try {
      console.log(`Fetching ${source.bank}: ${source.url}`);

      const res = await fetch(source.url, {
        headers: {
          'User-Agent':
            'CardDealsLK offer collector/0.1 (source monitoring)'
        },
        signal: AbortSignal.timeout(25000)
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const html = await res.text();
      const text = stripHtml(html);

      console.log(`Page text length: ${text.length} characters`);

      const offers = await extract(source.bank, source.url, text);

      console.log(`AI extracted: ${offers.length} offers`);

      if (offers.length) {
        const { error } = await db
          .from('offers')
          .upsert(offers, { onConflict: 'fingerprint' });

        if (error) {
          throw error;
        }

        total += offers.length;

        console.log(
          `Extracted ${offers.length} offers; saved as needs_review.`
        );
      } else {
        console.log('No offers extracted.');
      }
    } catch (err) {
      console.error(`Source failed: ${source.bank}`, err);
    }
  }

  console.log(`Collector finished. ${total} offer records processed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
