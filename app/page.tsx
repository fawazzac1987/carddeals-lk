
'use client';

import { useEffect, useMemo, useState } from 'react';

type DatabaseOffer = {
  id: string;
  bank: string;
  merchant: string;
  discount_text: string;
  category: string;
  summary: string;
  valid_until: string | null;
  card_types?: string[] | null;
  source_url?: string;
  status?: string;
};

type Offer = {
  id: string;
  bank: string;
  merchant: string;
  discount: string;
  category: string;
  description: string;
  validUntil: string;
  icon: string;
  sourceUrl?: string;
  status?: string;
};

const categories = [
  'All offers',
  'Hotels',
  'Grocery',
  'Dining',
  'Shopping',
  'Travel',
  'Entertainment',
  'Wellness',
  'Fuel',
  'Other',
];

const bankColors: Record<string, string> = {
  'Seylan Bank': '#087f67',
  'Commercial Bank': '#164b96',
  'Sampath Bank': '#563b99',
  'HNB': '#0875bb',
  'Nations Trust Bank': '#512d80',
  'DFCC': '#008b91',
  'NDB': '#e16a21',
  "People's Bank": '#c62828',
  "People's Bank": '#c62828',
  'BOC': '#164b96',
};

const categoryIcons: Record<string, string> = {
  Hotels: '🏨',
  Grocery: '🛒',
  Dining: '🍽️',
  Shopping: '🛍️',
  Travel: '✈️',
  Entertainment: '🎬',
  Wellness: '💆',
  Fuel: '⛽',
  Other: '💳',
};

function formatDate(date: string | null) {
  if (!date) return 'Not specified';

  // Avoid timezone shifts for date-only values from the database
  const parts = date.split('-');

  if (parts.length === 3) {
    const [year, month, day] = parts;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    return parsed.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  return date;
}

function discountNumber(discount: string) {
  const match = discount.match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

export default function Home() {
  const [allOffers, setAllOffers] = useState<Offer[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All offers');
  const [bank, setBank] = useState('All banks');
  const [sortHigh, setSortHigh] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadOffers() {
      try {
        setLoading(true);
        setError('');

        const response = await fetch('/api/offers', {
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`Failed to load offers (${response.status})`);
        }

        const result = await response.json();

        // Supports either a direct array or { offers: [...] }
        const rows: DatabaseOffer[] = Array.isArray(result)
          ? result
          : result.offers || [];

        const mappedOffers: Offer[] = rows.map((o) => ({
          id: String(o.id),
          bank: o.bank,
          merchant: o.merchant,
          discount: o.discount_text || 'Offer',
          category: o.category || 'Other',
          description: o.summary || 'See offer details.',
          validUntil: formatDate(o.valid_until),
          icon: categoryIcons[o.category] || '💳',
          sourceUrl: o.source_url,
          status: o.status,
        }));

        setAllOffers(mappedOffers);
      } catch (err) {
        console.error('Offer loading error:', err);
        setError(
          'Unable to load live offers right now. Please try again later.'
        );
      } finally {
        setLoading(false);
      }
    }

    loadOffers();
  }, []);

  const banks = useMemo(
    () => ['All banks', ...Array.from(new Set(allOffers.map((o) => o.bank))).sort()],
    [allOffers]
  );

  const availableCategories = useMemo(
    () => [
      'All offers',
      ...Array.from(new Set(allOffers.map((o) => o.category))).sort(),
    ],
    [allOffers]
  );

  const offers = useMemo(() => {
    const filtered = allOffers.filter(
      (o) =>
        (category === 'All offers' || o.category === category) &&
        (bank === 'All banks' || o.bank === bank) &&
        `${o.bank} ${o.merchant} ${o.category} ${o.description}`
          .toLowerCase()
          .includes(search.toLowerCase())
    );

    if (sortHigh) {
      filtered.sort(
        (a, b) => discountNumber(b.discount) - discountNumber(a.discount)
      );
    }

    return filtered;
  }, [allOffers, search, category, bank, sortHigh]);

  return (
    <main>
      <section className="hero">
        <div className="topbar">
          <a className="brand" href="#">
            <span className="brand-mark">✳</span> CardDeals{' '}
            <span className="brand-lk">LK</span>
          </a>
          <span className="top-label">SRI LANKA’S CARD OFFER FINDER</span>
        </div>

        <div className="hero-content">
          <div className="eyebrow">YOUR BANK CARDS, WORKING HARDER</div>
          <h1>
            Find the deal.
            <br />
            Keep the savings.
          </h1>
          <p>Discover card promotions across Sri Lanka—all in one place.</p>

          <label className="search-wrap">
            <span>⌕</span>
            <input
              aria-label="Search offers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hotels, groceries, restaurants…"
            />
          </label>
        </div>

        <div className="hero-decoration" aria-hidden="true">
          <div className="orb orb1" />
          <div className="orb orb2" />
          <div className="mini-card">
            <span>✳ CardDeals LK</span>
            <strong>Save more.</strong>
            <div className="dots">● ● ● ●</div>
          </div>
        </div>
      </section>

      <section className="content">
        <div className="intro-row">
          <div>
            <div className="section-eyebrow">DISCOVER</div>
            <h2>Explore offers</h2>
          </div>

          <div className="offer-count">
            {loading ? 'Loading offers…' : `${offers.length} deals found`}
          </div>
        </div>

        <div className="category-row" role="tablist" aria-label="Offer categories">
          {categories
            .filter((c) => c === 'All offers' || availableCategories.includes(c))
            .map((c) => (
              <button
                key={c}
                className={`category-pill ${category === c ? 'selected' : ''}`}
                onClick={() => setCategory(c)}
              >
                {c === 'Hotels'
                  ? '🏨 '
                  : c === 'Grocery'
                  ? '🛒 '
                  : c === 'Dining'
                  ? '🍽️ '
                  : c === 'Shopping'
                  ? '🛍️ '
                  : c === 'Travel'
                  ? '✈️ '
                  : c === 'Fuel'
                  ? '⛽ '
                  : ''}
                {c}
              </button>
            ))}
        </div>

        <div className="filter-row">
          <label className="select-label">
            BANK
            <select value={bank} onChange={(e) => setBank(e.target.value)}>
              {banks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <button
            className={`sort-button ${sortHigh ? 'sort-on' : ''}`}
            onClick={() => setSortHigh((v) => !v)}
          >
            ↕ Highest discount {sortHigh ? '✓' : ''}
          </button>
        </div>

        {loading && (
          <div className="empty-state">
            <h3>Loading live bank offers…</h3>
            <p>Fetching the latest offers from our database.</p>
          </div>
        )}

        {error && (
          <div className="empty-state">
            <div>⚠️</div>
            <h3>Could not load offers</h3>
            <p>{error}</p>
            <button onClick={() => window.location.reload()}>Try again</button>
          </div>
        )}

        {!loading && !error && (
          <>
            <div className="cards-grid">
              {offers.map((o) => {
                const bankColor = bankColors[o.bank] || '#365b87';

                return (
                  <article
                    className="offer-card"
                    key={o.id}
                    style={{
                      borderTop: `3px solid ${bankColor}`,
                    }}
                  >
                    <div className="card-top">
                      <span
                        className="bank-name"
                        style={{ color: bankColor }}
                      >
                        {o.bank}
                      </span>
                      <span className="offer-icon">{o.icon}</span>
                    </div>

                    <div className="discount-value">
                      {o.discount}
                      <small> OFF</small>
                    </div>

                    <h3>{o.merchant}</h3>

                    <p className="offer-description">{o.description}</p>

                    <div className="offer-category">{o.category}</div>

                    {o.status && (
                      <div className="offer-category">
                        {o.status === 'needs_review' ? '⏳ Under review' : o.status}
                      </div>
                    )}

                    <div className="card-bottom">
                      <span>🇱🇰 Sri Lanka</span>
                      <span>Until {o.validUntil}</span>
                    </div>

                    {o.sourceUrl && (
                      <a
                        href={o.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="offer-source"
                      >
                        View original offer ↗
                      </a>
                    )}
                  </article>
                );
              })}
            </div>

            {offers.length === 0 && (
              <div className="empty-state">
                <div>🔎</div>
                <h3>No offers found</h3>
                <p>Try a different keyword, category or bank.</p>
                <button
                  onClick={() => {
                    setSearch('');
                    setCategory('All offers');
                    setBank('All banks');
                  }}
                >
                  Reset filters
                </button>
              </div>
            )}
          </>
        )}

        <div className="disclaimer">
          <span>ⓘ</span>
          <p>
            <strong>Offers catalogue:</strong> Offers are collected from bank
            sources. Please verify the terms, card eligibility and validity
            directly with the issuing bank before making a purchase.
          </p>
        </div>
      </section>

      <footer>
        <a className="brand footer-brand">
          <span className="brand-mark">✳</span> CardDeals{' '}
          <span className="brand-lk">LK</span>
        </a>
        <p>One place to discover card offers across Sri Lanka.</p>
        <span>Live catalogue · v0.2</span>
      </footer>
    </main>
  );
}
