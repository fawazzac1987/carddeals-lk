
import crypto from 'crypto';

// Convert HTML into readable text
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

// Test Seylan Read More link discovery (page 1 only)
async function testSeylanReadMoreLinks() {
  const url = 'https://www.seylan.lk/Promotions/Cards';

  console.log('========================================');
  console.log('CARDDEALS LK - SEYLAN LINK TEST');
  console.log('========================================');
  console.log('Page: 1 only');
  console.log('AI: Disabled');
  console.log('Supabase: Disabled');
  console.log('Starting fetch...\n');

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    },
    signal: AbortSignal.timeout(25000)
  });

  if (!res.ok) {
    throw new Error(`Seylan returned HTTP ${res.status}`);
  }

  const html = await res.text();

  console.log(`HTML downloaded: ${html.length} characters`);

  // Find anchor tags containing Read More text
  const anchors = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || [];

  const links: { label: string; url: string }[] = [];

  for (const anchor of anchors) {
    const hrefMatch = anchor.match(/href\s*=\s*["']([^"']+)["']/i);

    if (!hrefMatch) continue;

    const label = stripHtml(anchor);

    if (!/read\s*more/i.test(label)) continue;

    try {
      const fullUrl = new URL(hrefMatch[1], url).toString();

      links.push({
        label: label || 'READ MORE',
        url: fullUrl
      });
    } catch {
      console.log(`Skipping invalid URL: ${hrefMatch[1]}`);
    }
  }

  // Remove duplicate URLs
  const uniqueLinks = Array.from(
    new Map(links.map((link) => [link.url, link])).values()
  );

  console.log('\n========================================');
  console.log(`READ MORE LINKS FOUND: ${uniqueLinks.length}`);
  console.log('========================================\n');

  uniqueLinks.forEach((link, index) => {
    console.log(`${index + 1}. ${link.label}`);
    console.log(`   ${link.url}\n`);
  });

  if (uniqueLinks.length === 0) {
    console.log('No Read More links were found.');
    console.log('The website HTML structure may need investigation.');
  }

  console.log('========================================');
  console.log('TEST COMPLETE');
  console.log('========================================');

  return uniqueLinks;
}

async function main() {
  await testSeylanReadMoreLinks();
}

main().catch((error) => {
  console.error('Collector test failed:', error);
  process.exit(1);
});
