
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

function getTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? stripHtml(match[1]) : 'Title not found';
}

function findDateContext(text: string): string[] {
  const patterns = [
    /\b(valid|validity|valid till|valid until|until|till|offer period|period|from|starting|ends|ending|expires|expiry|date)\b/gi,
    /\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/g,
    /\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{2,4}\b/gi,
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}\b/gi
  ];

  const snippets: string[] = [];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      const start = Math.max(0, index - 120);
      const end = Math.min(text.length, index + match[0].length + 180);

      const snippet = text.slice(start, end).trim();

      if (
        snippet &&
        !snippets.some((existing) => existing === snippet)
      ) {
        snippets.push(snippet);
      }
    }
  }

  return snippets.slice(0, 12);
}

async function testSeylanOfferDetails() {
  const listingUrl = 'https://www.seylan.lk/Promotions/Cards';

  console.log('========================================');
  console.log('CARDDEALS LK - OFFER DETAIL TEST');
  console.log('========================================');
  console.log('AI: Disabled');
  console.log('Supabase: Disabled');
  console.log('Starting listing page fetch...\n');

  const listingResponse = await fetch(listingUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    },
    signal: AbortSignal.timeout(25000)
  });

  if (!listingResponse.ok) {
    throw new Error(`Listing page HTTP ${listingResponse.status}`);
  }

  const listingHtml = await listingResponse.text();

  const anchors =
    listingHtml.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];

  const links: { label: string; url: string }[] = [];

  for (const anchor of anchors) {
    const hrefMatch = anchor.match(/href\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) continue;

    const label = stripHtml(anchor);

    if (!/read\s*more/i.test(label)) continue;

    try {
      links.push({
        label: label || 'Read More',
        url: new URL(hrefMatch[1], listingUrl).toString()
      });
    } catch {
      console.log(`Invalid link skipped: ${hrefMatch[1]}`);
    }
  }

  const uniqueLinks = [
    ...new Map(links.map((link) => [link.url, link])).values()
  ];

  console.log(`Offer links found: ${uniqueLinks.length}\n`);

  for (let i = 0; i < uniqueLinks.length; i++) {
    const offer = uniqueLinks[i];

    console.log('----------------------------------------');
    console.log(`OFFER ${i + 1} OF ${uniqueLinks.length}`);
    console.log(`URL: ${offer.url}`);

    try {
      const response = await fetch(offer.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(25000)
      });

      console.log(`HTTP Status: ${response.status}`);

      if (!response.ok) {
        console.log('Could not fetch this offer page.');
        continue;
      }

      const html = await response.text();
      const title = getTitle(html);
      const text = stripHtml(html);

      console.log(`Title: ${title}`);
      console.log(`Page text length: ${text.length}`);

      const dateInfo = findDateContext(text);

      console.log('\nDATE / VALIDITY INFORMATION:');

      if (dateInfo.length === 0) {
        console.log('No date-related text detected.');
      } else {
        dateInfo.forEach((snippet, index) => {
          console.log(`${index + 1}. ${snippet}`);
        });
      }

      console.log('\n');
    } catch (error) {
      console.log(
        `Error reading offer page: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }

    // Brief pause between requests
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.log('========================================');
  console.log('DETAIL TEST COMPLETED');
  console.log('========================================');
}

async function main() {
  await testSeylanOfferDetails();
}

main().catch((error) => {
  console.error('Collector failed:', error);
  process.exit(1);
});
