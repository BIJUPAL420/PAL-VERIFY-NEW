-- PAL VERIFY multi-verification-company foundation.
-- Safe phase 1: introduces tenant identity and backfills all existing data into
-- one legacy tenant. Existing workflow policies are intentionally NOT changed
-- in this phase; tenant isolation is activated only after every query, RPC,
-- Edge Function and storage policy has been updated in the follow-up phase.

begin;

create table if not exists public.verification_companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.verification_companies enable row level security;
-- No client-facing policy yet: only service-role operations can manage tenants
-- until the complete Super Admin UI and tenant-aware authorization are deployed.

do $$
declare
  t text;
  tables text[] := array[
    'profiles','cases','attendance','company_codes','field_reports',
    'case_verification_assignments','case_returns','verifier_locations',
    'billing_settings','company_invoices','employee_salary','salary_slips',
    'user_notifications'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'alter table public.%I add column if not exists verification_company_id uuid references public.verification_companies(id)',
        t
      );
    end if;
  end loop;
end $$;

-- Keep the current PAL Verify installation as the first tenant. Existing
-- users and records remain together; no existing case/report is reassigned
-- to a different person or deleted.
insert into public.verification_companies(name, slug, is_active, created_by)
select 'PAL Verify', 'pal-verify-existing', true, u.id
from auth.users u
where lower(u.email) = 'bijupalacc@gmail.com'
on conflict (slug) do update
set is_active = true;

-- Defensive fallback for installations where the Super Admin account has
-- not yet been created in auth.users: create the tenant without an owner link.
insert into public.verification_companies(name, slug, is_active)
values ('PAL Verify', 'pal-verify-existing', true)
on conflict (slug) do nothing;

do $$
declare
  tenant_id uuid;
begin
  select id into strict tenant_id
  from public.verification_companies
  where slug = 'pal-verify-existing';

  -- Profiles are the source of tenant ownership for all user-owned records.
  if to_regclass('public.profiles') is not null then
    update public.profiles
       set verification_company_id = tenant_id
     where verification_company_id is null;
  end if;

  if to_regclass('public.cases') is not null then
    update public.cases c
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = c.created_by
       and c.verification_company_id is null;
    update public.cases
       set verification_company_id = tenant_id
     where verification_company_id is null;
  end if;

  if to_regclass('public.attendance') is not null then
    update public.attendance a
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = a.user_id and a.verification_company_id is null;
  end if;

  if to_regclass('public.company_codes') is not null then
    update public.company_codes set verification_company_id = tenant_id
     where verification_company_id is null;
  end if;

  if to_regclass('public.field_reports') is not null then
    update public.field_reports fr
       set verification_company_id = coalesce(c.verification_company_id, tenant_id)
      from public.cases c
     where c.id = fr.case_id and fr.verification_company_id is null;
  end if;

  if to_regclass('public.case_verification_assignments') is not null then
    update public.case_verification_assignments a
       set verification_company_id = coalesce(c.verification_company_id, tenant_id)
      from public.cases c
     where c.id = a.case_id and a.verification_company_id is null;
  end if;

  if to_regclass('public.case_returns') is not null then
    update public.case_returns r
       set verification_company_id = coalesce(c.verification_company_id, tenant_id)
      from public.cases c
     where c.id = r.case_id and r.verification_company_id is null;
  end if;

  if to_regclass('public.verifier_locations') is not null then
    update public.verifier_locations v
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = v.verifier_id and v.verification_company_id is null;
  end if;

  if to_regclass('public.company_invoices') is not null then
    update public.company_invoices i
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = i.company_id and i.verification_company_id is null;
  end if;

  if to_regclass('public.employee_salary') is not null then
    update public.employee_salary s
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = s.user_id and s.verification_company_id is null;
  end if;

  if to_regclass('public.salary_slips') is not null then
    update public.salary_slips s
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = s.user_id and s.verification_company_id is null;
  end if;

  if to_regclass('public.user_notifications') is not null then
    update public.user_notifications n
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = n.user_id and n.verification_company_id is null;
  end if;

  if to_regclass('public.billing_settings') is not null then
    update public.billing_settings
       set verification_company_id = tenant_id
     where verification_company_id is null;
  end if;
end $$;

-- Indexes make subsequent tenant-scoped reads efficient.
do $$
declare
  t text;
  tables text[] := array[
    'profiles','cases','attendance','company_codes','field_reports',
    'case_verification_assignments','case_returns','verifier_locations',
    'billing_settings','company_invoices','employee_salary','salary_slips',
    'user_notifications'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'create index if not exists %I on public.%I (verification_company_id)',
        t || '_verification_company_idx', t
      );
    end if;
  end loop;
end $$;

-- The existing main account is recognized as Super Admin independently of
-- the tenant-local role list. This helper is not yet wired into policies.
create or replace function public.is_pal_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
      from auth.users u
      join public.profiles p on p.id = u.id
     where u.id = auth.uid()
       and lower(coalesce(u.email, '')) = 'bijupalacc@gmail.com'
       and lower(coalesce(p.role, '')) = 'admin'
  );
$$;

grant execute on function public.is_pal_super_admin() to authenticated;

commit;
