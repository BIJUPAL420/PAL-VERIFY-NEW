-- Company-wise, verification-type-wise billing rates and immutable invoice breakdown.
create table if not exists public.company_verification_rates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.profiles(id) on delete cascade,
  verification_type text not null,
  rate numeric(12,2) not null default 0 check (rate >= 0),
  updated_at timestamptz not null default now(),
  unique(company_id, verification_type)
);
alter table public.company_verification_rates enable row level security;
drop policy if exists "company verification rates admin manage" on public.company_verification_rates;
create policy "company verification rates admin manage"
on public.company_verification_rates for all to authenticated
using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');
alter table public.company_invoices
  add column if not exists verification_count integer not null default 0,
  add column if not exists rate_breakdown jsonb not null default '[]'::jsonb;
alter table public.company_invoices drop constraint if exists company_invoices_company_id_billing_month_key;
