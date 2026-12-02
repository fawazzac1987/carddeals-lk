
import crypto from "crypto";

const BASE_URL = "https://www.seylan.lk";
const BANK_NAME = "Seylan";
const MAX_LISTING_PAGES = 100;
const DELAY_MS = 400;
const MAX_PAGE_TEXT = 14000;

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

type ExtractedOffer = {
  merchant: string | null;
  discount_text: string | null;
  summary: string | null;
  card_types: string[];
  valid_from: string | null;
  valid_until: string | null;
  terms: string | null;
};

type ExistingOffer = {
  source_url: string;
  source_content_hash: string | null;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hash(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function cleanText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form[\s\S]*?<\/form>/gi, " ")
    .replace(/<script[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function getTitle(html: string): string {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  const raw = h1?.[1] || title?.[1] || "Seylan promotion";
  return cleanText(raw).slice(0, 250);
}

function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw, BASE_URL);

    if (url.hostname !== "www.seylan.lk") return null;
    if (!url.pathname || url.pathname === "/") return null;

    // Remove listing/filter parameters which caused malformed URLs before.
    url.search = "";
    url.hash = "";

    return url.href.replace(/\/$/, "");
  } catch {
    return null;
  }
}

function isPromotionUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    const path = url.pathname.toLowerCase();

    // Exclude the general promotion listing itself.
    if (
      path === "/promotions/cards" ||
      path === "/promotions/cards/"
    ) {
      return false;
    }

    // Accept detail pages, including Seylan's older promotion URL formats.
    return (
      path.startsWith("/promotions/cards/") ||
      path.includes("promo") ||
      path.includes("special") ||
      path.includes("discount")
    );
  } catch {
    return false;
  }
}

function getListingLinks(html: string): string[] {
  const found = new Set<string>();
  const regex = /href=["']([^"']+)["']/gi;

  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;

    const normalized = normalizeUrl(raw);
    if (!normalized) continue;
    if (!isPromotionUrl(normalized)) continue;

    found.add(normalized);
  }

  return [...found];
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 CardDealsLK/1.0",
      },
    });

    if (!response.ok) {
      console.log(`HTTP ${response.status}: ${url}`);
      return null;
    }

    return await response.text();
  } catch (error) {
    console.log(`Fetch error: ${url}`, error);
    return null;
  }
}

async function crawlListings(): Promise<string[]> {
  console.log("\n========== SEYLAN CRAWLER ==========\n");

  const allLinks = new Set<string>();
  const seenHashes = new Set<string>();

  for (let page = 1; page <= MAX_LISTING_PAGES; page++) {
    const listingUrl =
      page === 1
        ? `${BASE_URL}/Promotions/Cards`
        : `${BASE_URL}/Promotions/Cards?page=${page}`;

    console.log(`Listing page ${page}: ${listingUrl}`);

    const html = await fetchHtml(listingUrl);
    if (!html) break;

    const pageHash = hash(html);

    if (seenHashes.has(pageHash)) {
      console.log("Repeated listing page detected. Stopping.");
      break;
    }

    seenHashes.add(pageHash);

    const links = getListingLinks(html);
    let added = 0;

    for (const link of links) {
      if (!allLinks.has(link)) {
        allLinks.add(link);
        added++;
      }
    }

    console.log(
      `Found ${links.length} candidate links | ${added} new | ${allLinks.size} total`
    );

    if (added === 0 && page > 1) {
      console.log("No new links. Stopping pagination.");
      break;
    }

    await sleep(DELAY_MS);
  }

  const result = [...allLinks];

  console.log(`\nTotal candidate promotion pages: ${result.length}\n`);
  return result;
}

async function getExistingOffers(): Promise<ExistingOffer[]> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Missing Supabase environment variables.");
  }

  const url = `${SUPABASE_URL}/rest/v1/offers?select=source_url,source_content_hash&limit=1000`;

  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Supabase read failed: ${response.status} ${await response.text()}`);
  }

  return (await response.json()) as ExistingOffer[];
}

async function extractWithAI(
  title: string,
  sourceUrl: string,
  text: string
): Promise<ExtractedOffer[]> {
  if (!OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY.");
  }

  const prompt = `
You extract bank-card promotions for a Sri Lankan offers website.

Bank: Seylan Bank
Page title: ${title}
Source URL: ${sourceUrl}

Extract ONLY real promotion(s) described on this page.
Ignore navigation menus, website menus, search/filter controls, footer content,
bank marketing text, and unrelated links.

If a page contains several distinct merchant offers, return each as a separate offer.
Do not invent missing information.
If validity dates are not clear, use null.
If card types are not clear, use an empty array.
Merchant should be the actual shop/brand participating in the offer, not Seylan Bank.
Discount text should be concise and preserve the actual discount (example: "20% off credit cards, 10% off debit cards").
Summary should be a short customer-friendly sentence.
Terms should include important restrictions only.
Dates must be YYYY-MM-DD or null.
Do not interpret unrelated dates as offer dates.

If this page is not an actual promotion page, return an empty offers array.

Return JSON in this format:
{
  "offers": [
    {
      "merchant": "string or null",
      "discount_text": "string or null",
      "summary": "string or null",
      "card_types": ["string"],
      "valid_from": "YYYY-MM-DD or null",
      "valid_until": "YYYY-MM-DD or null",
      "terms": "string or null"
    }
  ]
}

Page text:
${text}
`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4.1-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "Extract promotion data accurately. Never invent offer details.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI error: ${response.status} ${await response.text()}`);
  }

  const json = await response.json();
  const content = json.choices?.[0]?.message?.content;

  if (!content) return [];

  const parsed = JSON.parse(content);
  return Array.isArray(parsed.offers) ? parsed.offers : [];
}

function isIsoDate(value: string | null): boolean {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidOffer(offer: ExtractedOffer): boolean {
  return (
    !!offer.merchant?.trim() &&
    !!offer.discount_text?.trim() &&
    offer.discount_text.length <= 500 &&
    offer.merchant.length <= 200
  );
}

function determineStatus(offer: ExtractedOffer): "active" | "expired" | "needs_review" {
  if (!isValidOffer(offer)) return "needs_review";
  if (!isIsoDate(offer.valid_until)) return "needs_review";

  const today = new Date().toISOString().slice(0, 10);

  if (offer.valid_until < today) return "expired";
  return "active";
}

function createFingerprint(merchant: string, sourceUrl: string, discount: string): string {
  return hash(
    `${BANK_NAME}|${merchant.toLowerCase().trim()}|${sourceUrl}|${discount.toLowerCase().trim()}`
  );
}

async function saveOffer(record: Record<string, unknown>): Promise<boolean> {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Missing Supabase environment variables.");
  }

  const url = `${SUPABASE_URL}/rest/v1/offers?on_conflict=fingerprint`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(record),
  });

  if (!response.ok) {
    console.error("Supabase upsert failed:", response.status, await response.text());
    return false;
  }

  return true;
}

async function runCollector() {
  if (!SUPABASE_URL || !SUPABASE_KEY || !OPENAI_API_KEY) {
    throw new Error(
      "Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or OPENAI_API_KEY."
    );
  }

  const links = await crawlListings();
  const existing = await getExistingOffers();

  const existingHashByUrl = new Map<string, string | null>();

  for (const row of existing) {
    existingHashByUrl.set(row.source_url, row.source_content_hash);
  }

  let pagesProcessed = 0;
  let pagesSkipped = 0;
  let aiCalls = 0;
  let offersExtracted = 0;
  let saved = 0;
  let failed = 0;
  let needsReview = 0;

  console.log("\n========== PROCESSING OFFERS ==========\n");

  for (const sourceUrl of links) {
    const html = await fetchHtml(sourceUrl);

    if (!html) {
      failed++;
      continue;
    }

    const contentHash = hash(html);
    const previousHash = existingHashByUrl.get(sourceUrl);

    // Skip AI processing when the page content hasn't changed.
    if (previousHash && previousHash === contentHash) {
      pagesSkipped++;
      console.log(`SKIPPED unchanged page: ${sourceUrl}`);
      continue;
    }

    const title = getTitle(html);
    const text = cleanText(html).slice(0, MAX_PAGE_TEXT);

    console.log(`\nProcessing: ${title}`);
    console.log(sourceUrl);

    aiCalls++;

    let offers: ExtractedOffer[];

    try {
      offers = await extractWithAI(title, sourceUrl, text);
    } catch (error) {
      console.error("AI extraction failed:", error);
      failed++;
      await sleep(DELAY_MS);
      continue;
    }

    pagesProcessed++;
    offersExtracted += offers.length;

    if (offers.length === 0) {
      console.log("No promotion extracted. Page skipped.");
      await sleep(DELAY_MS);
      continue;
    }

    for (const offer of offers) {
      if (!isValidOffer(offer)) {
        console.log("Rejected incomplete offer:", offer);
        needsReview++;
        continue;
      }

      const merchant = offer.merchant!.trim();
      const discountText = offer.discount_text!.trim();
      const fingerprint = createFingerprint(merchant, sourceUrl, discountText);
      const status = determineStatus(offer);

      if (status === "needs_review") needsReview++;

      const record = {
        bank: BANK_NAME,
        merchant,
        category: "General",
        discount_text: discountText,
        summary: offer.summary?.trim() || discountText,
        card_types: offer.card_types || [],
        valid_from: isIsoDate(offer.valid_from) ? offer.valid_from : null,
        valid_until: isIsoDate(offer.valid_until) ? offer.valid_until : null,
        terms: offer.terms?.trim() || null,
        source_url: sourceUrl,
        source_title: title,
        source_checked_at: new Date().toISOString(),
        source_content_hash: contentHash,
        status,
        fingerprint,
      };

      const success = await saveOffer(record);

      if (success) {
        saved++;
        console.log(`SAVED: ${merchant} | ${discountText} | ${status}`);
      } else {
        failed++;
      }
    }

    await sleep(DELAY_MS);
  }

  console.log("\n====================================");
  console.log("CARDDEALS LK COLLECTOR SUMMARY");
  console.log("====================================");
  console.log(`Candidate pages: ${links.length}`);
  console.log(`Pages processed: ${pagesProcessed}`);
  console.log(`Pages skipped (unchanged): ${pagesSkipped}`);
  console.log(`AI calls: ${aiCalls}`);
  console.log(`Offers extracted: ${offersExtracted}`);
  console.log(`Offers saved/upserted: ${saved}`);
  console.log(`Needs review: ${needsReview}`);
  console.log(`Failures: ${failed}`);
  console.log("====================================");
}

runCollector().catch((error) => {
  console.error("Collector failed:", error);
  process.exit(1);
});
