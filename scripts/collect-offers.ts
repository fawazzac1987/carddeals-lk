
import crypto from 'crypto';

const BASE_URL = 'https://www.seylan.lk/Promotions/Cards';
const MAX_PAGES = 100;
const DELAY_MS = 400;

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function getPageUrl(page: number): string {
  if (page === 1) return BASE_URL;

  return `${BASE_URL}?page=${page}`;
}

function getReadMoreLinks(
  html: string,
  pageUrl: string
): { label: string; url: string }[] {
  const anchors =
    html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];

  const links: { label: string; url: string }[] = [];

  for (const anchor of anchors) {
    const hrefMatch = anchor.match(/href\s*=\s*["']([^"']+)["']/i);

    if (!hrefMatch) continue;

    const label = stripHtml(anchor);

    if (!/read\s*more/i.test(label)) continue;

    try {
      const fullUrl = new URL(hrefMatch[1], pageUrl).toString();

      // Ignore links outside Seylan's website
      if (!fullUrl.startsWith('https://www.seylan.lk/')) continue;

      links.push({
        label: label.trim() || 'Read More',
        url: fullUrl
      });
    } catch {
      // Ignore malformed links
    }
  }

  return links;
}

async function crawlSeylanPages() {
  console.log('========================================');
  console.log('CARDDEALS LK - FULL SEYLAN LINK CRAWL');
  console.log('========================================');
  console.log('AI: Disabled');
  console.log('Supabase: Disabled');
  console.log(`Maximum pages: ${MAX_PAGES}`);
  console.log('Starting crawl...\n');

  const visitedPageHashes = new Set<string>();
  const allOfferLinks = new Map<string, { label: string; url: string }>();

  let pagesFetched = 0;

  for (let page = 1; page <= MAX_PAGES; page++) {
    const pageUrl = getPageUrl(page);

    console.log(`\nFetching listing page ${page}: ${pageUrl}`);

    try {
      const response = await fetch(pageUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(25000)
      });

      console.log(`HTTP Status: ${response.status}`);

      if (!response.ok) {
        console.log('Page fetch failed. Stopping crawl.');
        break;
      }

      const html = await response.text();

      if (!html.trim()) {
        console.log('Empty page received. Stopping crawl.');
        break;
      }

      // Detect repeated listing pages
      const pageHash = crypto
        .createHash('sha256')
        .update(html)
        .digest('hex');

      if (visitedPageHashes.has(pageHash)) {
        console.log('Repeated page detected. Stopping crawl.');
        break;
      }

      visitedPageHashes.add(pageHash);
      pagesFetched++;

      const links = getReadMoreLinks(html, pageUrl);

      console.log(`Read More links on page: ${links.length}`);

      let newLinks = 0;

      for (const link of links) {
        if (!allOfferLinks.has(link.url)) {
          allOfferLinks.set(link.url, link);
          newLinks++;
        }
      }

      console.log(`New unique links added: ${newLinks}`);
      console.log(`Total unique links so far: ${allOfferLinks.size}`);

      // Stop if a page has no offer links
      if (links.length === 0) {
        console.log('No offer links on this page. Stopping crawl.');
        break;
      }

      // Stop if page only contains links we already discovered
      if (newLinks === 0) {
        console.log('No new offer links found. Stopping crawl.');
        break;
      }

      // Delay between requests
      if (page < MAX_PAGES) {
        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }
    } catch (error) {
      console.error(
        `Error fetching page ${page}:`,
        error instanceof Error ? error.message : String(error)
      );
      break;
    }
  }

  console.log('\n========================================');
  console.log('CRAWL SUMMARY');
  console.log('========================================');
  console.log(`Listing pages fetched: ${pagesFetched}`);
  console.log(`Unique offer links found: ${allOfferLinks.size}`);
  console.log('========================================\n');

  let index = 1;

  for (const link of allOfferLinks.values()) {
    console.log(`${index}. ${link.label}`);
    console.log(`   ${link.url}`);
    index++;
  }

  console.log('\n========================================');
  console.log('CRAWL TEST COMPLETED');
  console.log('========================================');

  return {
    pagesFetched,
    uniqueOfferLinks: allOfferLinks.size,
    links: Array.from(allOfferLinks.values())
  };
}

async function main() {
  await crawlSeylanPages();
}

main().catch((error) => {
  console.error('Collector failed:', error);
  process.exit(1);
});
