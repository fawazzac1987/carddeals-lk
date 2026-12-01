create extension if not exists pgcrypto;

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  bank text not null,
  merchant text not null,
  category text not null,
  discount_text text not null,
  summary text not null,
  card_types text[] default '{}',
  valid_from date,
  valid_until date,
  terms text,
  source_url text not null,
  source_title text,
  source_checked_at timestamptz not null default now(),
  status text not null default 'needs_review' check (status in ('active','expired','needs_review')),
  fingerprint text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists offers_status_expiry_idx on public.offers(status, valid_until);
create index if not exists offers_bank_idx on public.offers(bank);
create index if not exists offers_category_idx on public.offers(category);

-- Refresh status nightly: offers with a past end date are marked expired.
create or replace function public.expire_carddeals_offers()
returns void language sql as $$
  update public.offers set status='expired', updated_at=now()
  where valid_until is not null and valid_until < current_date and status <> 'expired';
$$;
