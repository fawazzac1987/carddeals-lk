
import crypto from "crypto";

const BASE_URL = "https://www.seylan.lk";
const MAX_PAGES = 100;
const MAX_DETAIL_PAGES = 20;
const DELAY_MS = 500;

type OfferResult = {
  bank: string;
  merchant: string | null;
  discountText: string | null;
  cardTypes: string[];
  validityText: string | null;
  termsSnippet: string | null;
  sourceUrl: string;
  sourceTitle: string;
  needsReview: boolean;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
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

function getPageUrl(page: number): string {
  return page === 1
    ? `${BASE_URL}/Promotions/Cards`
    : `${BASE_URL}/Promotions/Cards?page=${page}`;
}

function getReadMoreLinks(html: string): string[] {
  const links = new Set<string>();

  const regex = /href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    const rawUrl = match[1];

    if (!rawUrl) continue;

    const url = rawUrl.trim();

    if (
      url.includes("promotions") ||
      url.includes("promo") ||
      url.includes("special") ||
      url.includes("discount") ||
      url.includes("offer")
    ) {
      try {
        const absoluteUrl = new URL(url, BASE_URL).href;

        if (absoluteUrl.startsWith(BASE_URL)) {
          links.add(absoluteUrl.split("#")[0]);
        }
      } catch {
        // Ignore malformed URLs
      }
    }
  }

  return [...links];
}

function getTitle(html: string): string {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);

  if (h1Match?.[1]) {
    return stripHtml(h1Match[1]);
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  if (titleMatch?.[1]) {
    return stripHtml(titleMatch[1]);
  }

  return "Unknown offer";
}

function extractMerchant(title: string): string | null {
  let merchant = title
    .replace(/\|\s*Banks in Sri Lanka.*$/i, "")
    .replace(/\|\s*Commercial Banks in Sri Lanka.*$/i, "")
    .replace(/\|\s*Seylan Bank.*$/i, "")
    .replace(/\|\s*Seylan.*$/i, "")
    .trim();

  merchant = merchant.replace(/\s+/g, " ").trim();

  if (!merchant || merchant.toLowerCase() === "unknown offer") {
    return null;
  }

  return merchant;
}

function extractDiscount(text: string): string | null {
  const sentences = text
    .split(/[.!?]\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const discountPattern =
    /\b(?:up\s+to\s+)?\d{1,3}\s*%\s*(?:off|discount|discounts?)?\b/i;

  const matches = sentences.filter((sentence =>
    discountPattern.test(sentence)
  ));

  if (matches.length > 0) {
    return [...new Set(matches)].slice(0, 5).join(" | ").slice(0, 700);
  }

  // Fallback: locate discount percentages and capture surrounding text.
  const fallbackRegex = /\d{1,3}\s*%/g;
  const snippets: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = fallbackRegex.exec(text)) !== null) {
    const start = Math.max(0, match.index - 100);
    const end = Math.min(text.length, match.index + 180);

    snippets.push(text.slice(start, end).trim());

    if (snippets.length >= 5) break;
  }

  return snippets.length ? snippets.join(" | ").slice(0, 700) : null;
}

function extractCardTypes(text: string): string[] {
  const cardTypes: string[] = [];

  const patterns: [string, RegExp][] = [
    ["Credit Card", /\bcredit\s*card(s)?\b/i],
    ["Debit Card", /\bdebit\s*card(s)?\b/i],
    ["Visa", /\bvisa\b/i],
    ["Mastercard", /\bmaster\s*card\b|\bmastercard\b/i],
    ["Amex", /\bamex\b|\bamerican\s*express\b/i],
    ["Platinum", /\bplatinum\b/i],
    ["Gold", /\bgold\b/i],
    ["Titanium", /\btitanium\b/i],
    ["World", /\bworld\b/i],
    ["Signature", /\bsignature\b/i],
  ];

  for (const [name, pattern] of patterns) {
    if (pattern.test(text)) {
      cardTypes.push(name);
    }
  }

  return cardTypes;
}

function extractValidity(text: string): string | null {
  const patterns = [
    /\bvalid\s+(?:on|from|until|till|up\s+to|through)[^.!?]{0,150}/gi,
    /\bvalidity\s*[:\-]?\s*[^.!?]{0,150}/gi,
    /\b(?:offer|promotion)\s+(?:valid|available)\s+[^.!?]{0,150}/gi,
    /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:&|and|to|-)\s*\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}\b/gi,
    /\b\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4}\b/gi,
  ];

  const found: string[] = [];

  for (const pattern of patterns) {
    const matches = text.match(pattern);

    if (matches) {
      found.push(...matches);
    }
  }

  const cleaned = [...new Set(found)]
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  return cleaned.length ? cleaned.slice(0, 5).join(" | ").slice(0, 500) : null;
}

function extractTerms(text: string): string | null {
  const keywords = [
    "terms and conditions",
    "terms & conditions",
    "conditions apply",
    "minimum bill",
    "minimum purchase",
    "installment",
    "instalment",
    "valid only",
    "not applicable",
    "excluding",
  ];

  const lowerText = text.toLowerCase();

  let bestIndex = -1;

  for (const keyword of keywords) {
    const index = lowerText.indexOf(keyword);

    if (index !== -1 && (bestIndex === -1 || index < bestIndex)) {
      bestIndex = index;
    }
  }

  if (bestIndex !== -1) {
    return text.slice(bestIndex, bestIndex + 600).trim();
  }

  // If no specific terms section is detected, return a cautious text excerpt.
  return text.length > 0 ? text.slice(0, 400).trim() : null;
}

function calculateReviewFlag(result: OfferResult): boolean {
  return (
    !result.merchant ||
    !result.discountText ||
    !result.validityText ||
    result.cardTypes.length === 0
  );
}

async function crawlListingPages(): Promise<string[]> {
  console.log("======================================");
  console.log("SEYLAN LISTING CRAWLER");
  console.log("======================================");

  const allLinks = new Set<string>();
  const seenPageHashes = new Set<string>();

  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = getPageUrl(page);

    console.log(`Fetching listing page ${page}: ${url}`);

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 CardDealsLK-OfferCollector/1.0",
        },
      });

      if (!response.ok) {
        console.log(`HTTP ${response.status} - stopping crawl.`);
        break;
      }

      const html = await response.text();

      const pageHash = crypto
        .createHash("sha256")
        .update(html)
        .digest("hex");

      if (seenPageHashes.has(pageHash)) {
        console.log("Repeated page detected - stopping crawl.");
        break;
      }

      seenPageHashes.add(pageHash);

      const links = getReadMoreLinks(html);

      let newLinks = 0;

      for (const link of links) {
        if (!allLinks.has(link)) {
          allLinks.add(link);
          newLinks++;
        }
      }

      console.log(
        `Page ${page}: ${links.length} links | ${newLinks} new | total ${allLinks.size}`
      );

      if (newLinks === 0 && page > 1) {
        console.log("No new links found - stopping crawl.");
        break;
      }

      await sleep(DELAY_MS);
    } catch (error) {
      console.error(`Listing page ${page} failed:`, error);
      break;
    }
  }

  const finalLinks = [...allLinks];

  console.log("\nListing crawl complete.");
  console.log(`Unique offer links found: ${finalLinks.length}`);

  return finalLinks;
}

async function extractOffer(
  url: string
): Promise<OfferResult | null> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 CardDealsLK-OfferCollector/1.0",
      },
    });

    if (!response.ok) {
      console.log(`Failed to fetch ${url}: HTTP ${response.status}`);
      return null;
    }

    const html = await response.text();
    const sourceTitle = getTitle(html);
    const text = stripHtml(html);

    const result: OfferResult = {
      bank: "Seylan",
      merchant: extractMerchant(sourceTitle),
      discountText: extractDiscount(text),
      cardTypes: extractCardTypes(text),
      validityText: extractValidity(text),
      termsSnippet: extractTerms(text),
      sourceUrl: url,
      sourceTitle,
      needsReview: false,
    };

    result.needsReview = calculateReviewFlag(result);

    return result;
  } catch (error) {
    console.error(`Extraction failed for ${url}:`, error);
    return null;
  }
}

async function testOfferDetails(links: string[]) {
  console.log("\n======================================");
  console.log("STRUCTURED EXTRACTION TEST");
  console.log("======================================");
  console.log(`Testing first ${MAX_DETAIL_PAGES} offers`);
  console.log("AI calls: 0");
  console.log("Supabase writes: 0");
  console.log("--------------------------------------\n");

  const testLinks = links.slice(0, MAX_DETAIL_PAGES);

  const results: OfferResult[] = [];

  let attempted = 0;
  let successful = 0;
  let failed = 0;
  let flagged = 0;

  for (const url of testLinks) {
    attempted++;

    console.log(`\n[${attempted}/${testLinks.length}] ${url}`);

    const result = await extractOffer(url);

    if (!result) {
      failed++;
      await sleep(DELAY_MS);
      continue;
    }

    successful++;

    if (result.needsReview) {
      flagged++;
    }

    results.push(result);

    console.log(JSON.stringify(result, null, 2));

    await sleep(DELAY_MS);
  }

  console.log("\n======================================");
  console.log("EXTRACTION TEST SUMMARY");
  console.log("======================================");
  console.log(`Attempted: ${attempted}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log(`Needs review: ${flagged}`);
  console.log(`AI calls: 0`);
  console.log(`Supabase writes: 0`);
  console.log("======================================");

  console.log("\nFINAL RESULTS JSON:");
  console.log(JSON.stringify(results, null, 2));
}

async function main() {
  const links = await crawlListingPages();

  if (links.length === 0) {
    console.log("No offer links found.");
    return;
  }

  await testOfferDetails(links);
}

main().catch((error) => {
  console.error("Collector failed:", error);
  process.exit(1);
});
