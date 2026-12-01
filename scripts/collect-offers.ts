
import crypto from 'crypto';

const BASE_URL = 'https://www.seylan.lk/Promotions/Cards';
const MAX_PAGES = 100;
const MAX_DETAIL_PAGES = 20;
const DELAY_MS = 500;

type OfferLink = {
  label: string;
  url: string;
};

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) =>
      String.fromCharCode(Number(code))
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function getPageUrl(page: number): string {
  return page === 1 ? BASE_URL : `${BASE_URL}?page=${page}`;
}

function getReadMoreLinks(
  html: string,
  pageUrl: string
): OfferLink[] {
  const anchors =
    html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];

  const links: OfferLink[] = [];

  for (const anchor of anchors) {
    const hrefMatch = anchor.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const label = stripHtml(anchor);

    if (!/read\s*more/i.test(label)) continue;

    try {
      const fullUrl = new URL(hrefMatch[1], pageUrl).toString();

      if (!fullUrl.startsWith('https://www.seylan.lk/')) continue;

      links.push({
        label: label.trim() || 'Read More',
        url: fullUrl
      });
    } catch {
      // Skip malformed URLs
    }
  }

  return links;
}

function getTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? stripHtml(match[1]) : 'Title not found';
}

function getDateSnippets(text: string): string[] {
  const patterns = [
    /\b(valid|validity|valid till|valid until|until|till|offer period|period|from|starting|ends|ending|expires|expiry)\b/gi,
    /\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g,
    /\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{2,4}\b/gi,
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}\b/gi
  ];

  const snippets = new Set<string>();

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      const start = Math.max(0, index - 130);
      const end = Math.min(text.length, index + match[0].length + 220);

      snippets.add(text.slice(start, end).trim());
    }
  }

  return Array.from(snippets).slice(0, 8);
}

async function crawlListingPages(): Promise<OfferLink[]> {
  console.log('Starting Seylan listing crawl...');

  const visitedHashes = new Set<string>();
  const allLinks = new Map<string, OfferLink>();

  let pagesFetched = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const pageUrl = getPageUrl(page);

    console.log(`Fetching listing page ${page}: ${pageUrl}`);

    try {
      const response = await fetch(pageUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(25000)
      });

      console.log(`HTTP ${response.status}`);

      if (!response.ok) {
        console.log('Listing request failed. Stopping crawl.');
        break;
      }

      const html = await response.text();

      if (!html.trim()) {
        console.log('Empty page. Stopping crawl.');
        break;
      }

      const hash = crypto
        .createHash('sha256')
        .update(html)
        .digest('hex');

      if (visitedHashes.has(hash)) {
        console.log('Repeated page detected. Stopping crawl.');
        break;
      }

      visitedHashes.add(hash);
      pagesFetched++;

      const links = getReadMoreLinks(html, pageUrl);
      let newLinks = 0;

      for (const link of links) {
        if (!allLinks.has(link.url)) {
          allLinks.set(link.url, link);
          newLinks++;
        }
      }

      console.log(
        `Links: ${links.length} | New: ${newLinks} | Total unique: ${allLinks.size}`
      );

      if (links.length === 0 || newLinks === 0) {
        console.log('No new offer links. Stopping crawl.');
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    } catch (error) {
      console.log(
        `Listing page ${page} error: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
      break;
    }
  }

  console.log('\n========== LISTING SUMMARY ==========');
  console.log(`Listing pages fetched: ${pagesFetched}`);
  console.log(`Unique offer links: ${allLinks.size}`);
  console.log('==================================\n');

  return Array.from(allLinks.values());
}

async function testOfferDetails(links: OfferLink[]) {
  const selected = links.slice(0, MAX_DETAIL_PAGES);

  console.log('========== DETAIL PAGE TEST ==========');
  console.log(`Detail pages to test: ${selected.length}`);
  console.log('AI: Disabled');
  console.log('Supabase: Disabled');
  console.log('===================================\n');

  let successful = 0;
  let failed = 0;

  for (let i = 0; i < selected.length; i++) {
    const offer = selected[i];

    console.log('\n########################################');
    console.log(`DETAIL ${i + 1} OF ${selected.length}`);
    console.log(`URL: ${offer.url}`);
    console.log('########################################');

    try {
      const response = await fetch(offer.url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(25000)
      });

      console.log(`HTTP Status: ${response.status}`);

      if (!response.ok) {
        failed++;
        console.log('Failed to fetch detail page.');
        continue;
      }

      const html = await response.text();
      const title = getTitle(html);
      const text = stripHtml(html);
      const dateSnippets = getDateSnippets(text);

      successful++;

      console.log(`Title: ${title}`);
      console.log(`Text length: ${text.length}`);

      console.log('\nDATE / VALIDITY SNIPPETS:');

      if (dateSnippets.length === 0) {
        console.log('No date-related snippets detected.');
      } else {
        dateSnippets.forEach((snippet, j) => {
          console.log(`${j + 1}. ${snippet}`);
        });
      }

      console.log('\nOFFER TEXT PREVIEW (first 1800 characters):');
      console.log(text.slice(0, 1800));
    } catch (error) {
      failed++;
      console.log(
        `Detail error: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }

    if (i < selected.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
    }
  }

  console.log('\n========== DETAIL SUMMARY ==========');
  console.log(`Attempted: ${selected.length}`);
  console.log(`Successful: ${successful}`);
  console.log(`Failed: ${failed}`);
  console.log('AI calls: 0');
  console.log('Supabase writes: 0');
  console.log('=================================\n');
}

async function main() {
  console.log('======================================');
  console.log('CARDDEALS LK - SEYLAN 20 DETAIL TEST');
  console.log('======================================');

  const links = await crawlListingPages();
  await testOfferDetails(links);

  console.log('TEST COMPLETED');
}

main().catch((error) => {
  console.error('Collector failed:', error);
  process.exit(1);
});
