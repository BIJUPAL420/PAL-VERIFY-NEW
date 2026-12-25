-- PAL VERIFY monthly company billing.
-- Run this migration in Supabase SQL Editor after the completed_at migration.

create table if not exists public.billing_settings (
  id smallint primary key default 1 check (id = 1),
  per_case_rate numeric(12,2) not null default 0 check (per_case_rate >= 0),
  updated_at timestamptz not null default now()
);

insert into public.billing_settings (id, per_case_rate)
values (1, 0)
on conflict (id) do nothing;

create table if not exists public.company_invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.profiles(id) on delete restrict,
  company_name text not null,
  billing_month date not null,
  completed_case_count integer not null check (completed_case_count >= 0),
  rate_per_case numeric(12,2) not null check (rate_per_case >= 0),
  total_amount numeric(14,2) not null check (total_amount >= 0),
  case_ids uuid[] not null default '{}',
  payment_status text not null default 'Unpaid'
    check (payment_status in ('Paid','Unpaid')),
  issued_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (company_id, billing_month)
);

alter table public.billing_settings enable row level security;
alter table public.company_invoices enable row level security;

drop policy if exists "billing settings admin only" on public.billing_settings;
create policy "billing settings admin only"
on public.billing_settings for all to authenticated
using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');

drop policy if exists "invoice admin manage" on public.company_invoices;
create policy "invoice admin manage"
on public.company_invoices for all to authenticated
using (public.current_role() = 'admin')
with check (public.current_role() = 'admin');

drop policy if exists "company read own invoices" on public.company_invoices;
create policy "company read own invoices"
on public.company_invoices for select to authenticated
using (public.current_role() = 'company' and company_id = auth.uid());

create index if not exists company_invoices_month_idx
on public.company_invoices (billing_month desc);
