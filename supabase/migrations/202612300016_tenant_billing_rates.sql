-- Add tenant ownership to company-specific verification billing rates.
begin;

alter table public.company_verification_rates
  add column if not exists verification_company_id uuid references public.verification_companies(id);

update public.company_verification_rates r
   set verification_company_id = p.verification_company_id
  from public.profiles p
 where p.id = r.company_id
   and r.verification_company_id is null;

create index if not exists company_verification_rates_tenant_idx
  on public.company_verification_rates(verification_company_id);

alter table public.company_verification_rates enable row level security;
drop policy if exists tenant_boundary_gate on public.company_verification_rates;
create policy tenant_boundary_gate
on public.company_verification_rates as restrictive
for all to authenticated
using (
  public.is_pal_super_admin()
  or verification_company_id = public.current_verification_company_id()
)
with check (
  public.is_pal_super_admin()
  or verification_company_id = public.current_verification_company_id()
);

create or replace function public.enforce_company_verification_rate_tenant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  company_tenant uuid;
begin
  select verification_company_id into company_tenant
  from public.profiles where id = new.company_id;

  if company_tenant is null then
    raise exception 'Selected Company account was not found in a Verification Company.'
      using errcode = '42501';
  end if;

  if new.verification_company_id is null then
    new.verification_company_id := company_tenant;
  elsif new.verification_company_id <> company_tenant then
    raise exception 'Billing rate and Company account must belong to the same Verification Company.'
      using errcode = '42501';
  end if;

  if auth.uid() is not null and not public.is_pal_super_admin()
     and new.verification_company_id <> public.current_verification_company_id() then
    raise exception 'You cannot manage billing rates for another Verification Company.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_company_verification_rate_tenant on public.company_verification_rates;
create trigger enforce_company_verification_rate_tenant
before insert or update on public.company_verification_rates
for each row execute function public.enforce_company_verification_rate_tenant();

-- The default rate is one row per Verification Company, not one global row.
alter table public.billing_settings
  drop constraint if exists billing_settings_pkey;
alter table public.billing_settings
  add constraint billing_settings_pkey primary key (verification_company_id, id);

commit;
