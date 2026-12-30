-- PAL VERIFY phase 2B: enforce tenant boundaries on existing PAL Verify data.
-- This migration keeps the existing role/assignment policies in place and adds
-- a RESTRICTIVE tenant gate, so legacy Admin-wide policies cannot cross tenants.
-- Apply only after reviewing the complete PR; not yet run on production.

begin;

-- Include the two tables added after the initial tenant backfill.
alter table if exists public.field_report_drafts
  add column if not exists verification_company_id uuid references public.verification_companies(id);
alter table if exists public.device_push_tokens
  add column if not exists verification_company_id uuid references public.verification_companies(id);

do $$
declare
  tenant_id uuid;
begin
  select id into strict tenant_id
  from public.verification_companies
  where slug = 'pal-verify-existing';

  if to_regclass('public.field_report_drafts') is not null then
    update public.field_report_drafts d
       set verification_company_id = coalesce(c.verification_company_id, tenant_id)
      from public.cases c
     where c.id = d.case_id and d.verification_company_id is null;
  end if;

  if to_regclass('public.device_push_tokens') is not null then
    update public.device_push_tokens d
       set verification_company_id = coalesce(p.verification_company_id, tenant_id)
      from public.profiles p
     where p.id = d.user_id and d.verification_company_id is null;
  end if;
end $$;

-- New self-registered accounts continue to join the original PAL Verify tenant.
-- Company passcodes are validated within that tenant, not globally.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested text;
  entered_code text;
  company text;
  tenant_id uuid;
begin
  requested := coalesce(
    new.raw_user_meta_data->>'requested_role',
    new.raw_user_meta_data->>'role',
    'company'
  );
  entered_code := new.raw_user_meta_data->>'company_code';

  select id into tenant_id
  from public.verification_companies
  where slug = 'pal-verify-existing' and is_active = true;

  if tenant_id is null then
    raise exception 'PAL Verify Verification Company is not configured';
  end if;

  if requested not in ('company', 'supervisor', 'verifier') then
    raise exception 'Invalid account role';
  end if;

  if requested = 'company' then
    select company_name into company
    from public.company_codes
    where code = entered_code
      and active = true
      and verification_company_id = tenant_id;

    if company is null then
      raise exception 'Invalid or inactive company pass/code';
    end if;
  end if;

  insert into public.profiles(
    id, email, full_name, role, company_name, verification_company_id
  )
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    requested,
    company,
    tenant_id
  );

  return new;
end;
$$;

-- Every existing table with a tenant key receives a restrictive policy.
-- RESTRICTIVE means this tenant check is AND-ed with all legacy role policies.
do $$
declare
  t text;
  tables text[] := array[
    'profiles','cases','attendance','company_codes','field_reports',
    'case_verification_assignments','case_returns','verifier_locations',
    'billing_settings','company_invoices','employee_salary','salary_slips',
    'user_notifications','field_report_drafts','device_push_tokens'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists tenant_boundary_gate on public.%I', t);
      execute format(
        'create policy tenant_boundary_gate on public.%I as restrictive for all to authenticated using (public.is_pal_super_admin() or verification_company_id = public.current_verification_company_id()) with check (public.is_pal_super_admin() or verification_company_id = public.current_verification_company_id())',
        t
      );
    end if;
  end loop;
end $$;

-- Keep tenant_id consistent with the referenced user or parent case, and
-- prevent tenant users from moving rows into another tenant by editing the key.
create or replace function public.enforce_tenant_boundary()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reference_tenant uuid;
  reference_user uuid;
  reference_case uuid;
begin
  if tg_table_name = 'profiles' then
    if new.verification_company_id is null then
      select id into new.verification_company_id
      from public.verification_companies
      where slug = 'pal-verify-existing' and is_active = true;
    end if;
  elsif tg_table_name in ('cases') then
    reference_user := new.created_by;
    select verification_company_id into reference_tenant
    from public.profiles where id = reference_user;
  elsif tg_table_name in ('attendance','verifier_locations','employee_salary','salary_slips','user_notifications','device_push_tokens') then
    reference_user := new.user_id;
    select verification_company_id into reference_tenant
    from public.profiles where id = reference_user;
  elsif tg_table_name = 'company_invoices' then
    reference_user := new.company_id;
    select verification_company_id into reference_tenant
    from public.profiles where id = reference_user;
  elsif tg_table_name in ('field_reports','case_verification_assignments','case_returns','field_report_drafts') then
    reference_case := new.case_id;
    select verification_company_id into reference_tenant
    from public.cases where id = reference_case;
  elsif tg_table_name in ('company_codes','billing_settings') then
    reference_tenant := coalesce(new.verification_company_id, public.current_verification_company_id());
  end if;

  if reference_tenant is not null then
    if new.verification_company_id is null then
      new.verification_company_id := reference_tenant;
    elsif new.verification_company_id <> reference_tenant then
      raise exception 'Record and linked user/case must belong to the same Verification Company.'
        using errcode = '42501';
    end if;
  end if;

  if auth.uid() is not null and not public.is_pal_super_admin() then
    if new.verification_company_id is distinct from public.current_verification_company_id() then
      raise exception 'You cannot create or move records outside your Verification Company.'
        using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE'
     and old.verification_company_id is distinct from new.verification_company_id
     and auth.uid() is not null
     and not public.is_pal_super_admin() then
    raise exception 'Only the Super Admin can change a record Verification Company.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

do $$
declare
  t text;
  tables text[] := array[
    'profiles','cases','attendance','company_codes','field_reports',
    'case_verification_assignments','case_returns','verifier_locations',
    'billing_settings','company_invoices','employee_salary','salary_slips',
    'user_notifications','field_report_drafts','device_push_tokens'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists enforce_tenant_boundary on public.%I', t);
      execute format(
        'create trigger enforce_tenant_boundary before insert or update on public.%I for each row execute function public.enforce_tenant_boundary()',
        t
      );
    end if;
  end loop;
end $$;

-- Storage paths are currently user_id/case_id/... . Keep that format intact,
-- but verify the uploader and the referenced case belong to this tenant.
drop policy if exists "Verifier upload own field report photos" on storage.objects;
drop policy if exists "Team read field report photos" on storage.objects;
drop policy if exists "Company read own organization field report photos" on storage.objects;
drop policy if exists "Admin and company upload case photos" on storage.objects;
drop policy if exists "Authorized team read case photos" on storage.objects;
drop policy if exists "Assigned staff can view case photos" on storage.objects;

create policy "Tenant verifier upload field report photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'field-report-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.current_role() = 'verifier'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.verification_company_id = public.current_verification_company_id()
  )
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and c.verification_company_id = public.current_verification_company_id()
      and exists (
        select 1 from public.case_verification_assignments a
        where a.case_id = c.id and a.verifier_id = auth.uid()
      )
  )
);

create policy "Tenant team read field report photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'field-report-photos'
  and exists (
    select 1
    from public.profiles uploader
    where uploader.id::text = (storage.foldername(name))[1]
      and uploader.verification_company_id = public.current_verification_company_id()
  )
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and c.verification_company_id = public.current_verification_company_id()
      and (
        public.is_pal_super_admin()
        or public.current_role() = 'admin'
        or (public.current_role() = 'supervisor' and c.supervisor_id = auth.uid())
        or (public.current_role() = 'company' and (
          c.created_by = auth.uid()
          or lower(coalesce(c.organization_name,'')) = lower(coalesce(
            (select p.company_name from public.profiles p where p.id = auth.uid()), ''
          ))
        ))
        or (public.current_role() = 'verifier' and exists (
          select 1 from public.case_verification_assignments a
          where a.case_id = c.id and a.verifier_id = auth.uid()
        ))
      )
  )
);

create policy "Tenant admin company upload case photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'case-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.current_role() in ('admin','company')
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.verification_company_id = public.current_verification_company_id()
  )
);

create policy "Tenant team read case photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'case-photos'
  and exists (
    select 1 from public.profiles uploader
    where uploader.id::text = (storage.foldername(name))[1]
      and uploader.verification_company_id = public.current_verification_company_id()
  )
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and c.verification_company_id = public.current_verification_company_id()
      and (
        public.is_pal_super_admin()
        or public.current_role() = 'admin'
        or (public.current_role() = 'company' and c.created_by = auth.uid())
        or (public.current_role() = 'supervisor' and c.supervisor_id = auth.uid())
        or (public.current_role() = 'verifier' and (
          c.verifier_id = auth.uid()
          or exists (
            select 1 from public.case_verification_assignments a
            where a.case_id = c.id and a.verifier_id = auth.uid()
          )
        ))
      )
  )
);

commit;
