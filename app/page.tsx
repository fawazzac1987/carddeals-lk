'use client';

import { useMemo, useState } from 'react';

type Offer = {
  id: number; bank: string; merchant: string; discount: string; category: string;
  description: string; validUntil: string; icon: string; location: string;
};

const demoOffers: Offer[] = [
  { id: 1, bank: 'Seylan Bank', merchant: 'Southern Beach Resort', discount: '30%', category: 'Hotels', description: 'Illustrative hotel stay offer for selected cardholders.', validUntil: '31 Dec 2026', icon: '🏝️', location: 'Southern Province' },
  { id: 2, bank: 'Commercial Bank', merchant: 'Weekend Grocery', discount: '20%', category: 'Grocery', description: 'Illustrative savings on selected supermarket purchases.', validUntil: '15 Dec 2026', icon: '🛒', location: 'Islandwide' },
  { id: 3, bank: 'Sampath Bank', merchant: 'Dining & Buffet', discount: '25%', category: 'Dining', description: 'Illustrative discount at selected restaurants.', validUntil: '20 Dec 2026', icon: '🍽️', location: 'Colombo' },
  { id: 4, bank: 'HNB', merchant: 'Fashion Outlet', discount: '35%', category: 'Shopping', description: 'Illustrative promotion on selected fashion brands.', validUntil: '31 Dec 2026', icon: '🛍️', location: 'Islandwide' },
  { id: 5, bank: 'Seylan Bank', merchant: 'Coastal Getaway', discount: '40%', category: 'Hotels', description: 'Illustrative offer for selected southern hotels.', validUntil: '12 Dec 2026', icon: '🌊', location: 'Galle / Matara' },
  { id: 6, bank: 'Nations Trust Bank', merchant: 'Grocery Rewards', discount: '15%', category: 'Grocery', description: 'Illustrative savings at participating grocery stores.', validUntil: '28 Dec 2026', icon: '🥬', location: 'Islandwide' },
  { id: 7, bank: 'DFCC', merchant: 'Cafe Treats', discount: '20%', category: 'Dining', description: 'Illustrative café and coffee promotion.', validUntil: '10 Dec 2026', icon: '☕', location: 'Colombo' },
  { id: 8, bank: 'Commercial Bank', merchant: 'Home & Lifestyle', discount: '25%', category: 'Shopping', description: 'Illustrative discount at selected lifestyle shops.', validUntil: '22 Dec 2026', icon: '🪴', location: 'Islandwide' },
  { id: 9, bank: 'NDB', merchant: 'City Hotel Escape', discount: '25%', category: 'Hotels', description: 'Illustrative hotel promotion with card payment.', validUntil: '18 Dec 2026', icon: '🏨', location: 'Colombo' },
  { id: 10, bank: 'People’s Bank', merchant: 'Market Savings', discount: '10%', category: 'Grocery', description: 'Illustrative offer for selected shopping days.', validUntil: '30 Dec 2026', icon: '🥑', location: 'Islandwide' },
];
const categories = ['All offers', 'Hotels', 'Grocery', 'Dining', 'Shopping'];
const banks = ['All banks', ...Array.from(new Set(demoOffers.map(o => o.bank)))];

export default function Home() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All offers');
  const [bank, setBank] = useState('All banks');
  const [sortHigh, setSortHigh] = useState(false);
  const offers = useMemo(() => {
    const filtered = demoOffers.filter(o =>
      (category === 'All offers' || o.category === category) &&
      (bank === 'All banks' || o.bank === bank) &&
      `${o.bank} ${o.merchant} ${o.category} ${o.description} ${o.location}`.toLowerCase().includes(search.toLowerCase())
    );
    if (sortHigh) filtered.sort((a, b) => Number(b.discount.replace('%', '')) - Number(a.discount.replace('%', '')));
    return filtered;
  }, [search, category, bank, sortHigh]);

  return (
    <main>
      <section className="hero">
        <div className="topbar"><a className="brand" href="#"><span className="brand-mark">✳</span> CardDeals <span className="brand-lk">LK</span></a><span className="top-label">SRI LANKA’S CARD OFFER FINDER</span></div>
        <div className="hero-content">
          <div className="eyebrow">YOUR BANK CARDS, WORKING HARDER</div>
          <h1>Find the deal.<br/>Keep the savings.</h1>
          <p>Discover card promotions across Sri Lanka—all in one place.</p>
          <label className="search-wrap"><span>⌕</span><input aria-label="Search offers" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search hotels, groceries, restaurants…" /></label>
        </div>
        <div className="hero-decoration" aria-hidden="true"><div className="orb orb1"/><div className="orb orb2"/><div className="mini-card"><span>✳ CardDeals LK</span><strong>Save more.</strong><div className="dots">● ● ● ●</div></div></div>
      </section>
      <section className="content">
        <div className="intro-row"><div><div className="section-eyebrow">DISCOVER</div><h2>Explore offers</h2></div><div className="offer-count">{offers.length} deals found</div></div>
        <div className="category-row" role="tablist" aria-label="Offer categories">{categories.map(c=><button key={c} className={`category-pill ${category===c?'selected':''}`} onClick={()=>setCategory(c)}>{c==='Hotels'?'🏨 ':c==='Grocery'?'🛒 ':c==='Dining'?'🍽️ ':c==='Shopping'?'🛍️ ':''}{c}</button>)}</div>
        <div className="filter-row"><label className="select-label">BANK<select value={bank} onChange={e=>setBank(e.target.value)}>{banks.map(b=><option key={b}>{b}</option>)}</select></label><button className={`sort-button ${sortHigh?'sort-on':''}`} onClick={()=>setSortHigh(v=>!v)}>↕ Highest discount {sortHigh?'✓':''}</button></div>
        <div className="cards-grid">{offers.map(o=><article className="offer-card" key={o.id}><div className="card-top"><span className="bank-name">{o.bank}</span><span className="offer-icon">{o.icon}</span></div><div className="discount-value">{o.discount}<small> OFF</small></div><h3>{o.merchant}</h3><p className="offer-description">{o.description}</p><div className="offer-category">{o.category}</div><div className="card-bottom"><span>📍 {o.location}</span><span>Until {o.validUntil}</span></div></article>)}</div>
        {offers.length===0&&<div className="empty-state"><div>🔎</div><h3>No offers found</h3><p>Try a different keyword, category or bank.</p><button onClick={()=>{setSearch('');setCategory('All offers');setBank('All banks')}}>Reset filters</button></div>}
        <div className="disclaimer"><span>ⓘ</span><p><strong>Demo catalogue:</strong> Offers on this prototype are fictional examples and have not been verified with banks. Live offers will be added in a later build.</p></div>
      </section>
      <footer><a className="brand footer-brand"><span className="brand-mark">✳</span> CardDeals <span className="brand-lk">LK</span></a><p>One place to discover card offers across Sri Lanka.</p><span>Prototype · v0.1</span></footer>
    </main>
  );
}
