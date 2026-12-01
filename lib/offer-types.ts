export type Offer = {
  id?: string;
  bank: string;
  merchant: string;
  category: string;
  discount_text: string;
  summary: string;
  card_types?: string[];
  valid_from?: string | null;
  valid_until?: string | null;
  terms?: string;
  source_url: string;
  source_title?: string;
  source_checked_at?: string;
  status?: 'active' | 'expired' | 'needs_review';
  fingerprint: string;
};
