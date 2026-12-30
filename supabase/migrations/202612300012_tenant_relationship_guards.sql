-- PAL VERIFY phase 2C: validate cross-table tenant relationships.
-- The restrictive row policies in phase 2B protect ordinary API access.
-- These triggers also protect rows written by SECURITY DEFINER workflows.

begin;

create or replace function public.enforce_tenant_boundary()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  reference_tenant uuid;
  linked_tenant uuid;
  reference_user uuid;
  reference_case uuid;
begin
  if tg_table_name = 'profiles' then
    if new.verification_company_id is null then
      select id into new.verification_company_id
      from public.verification_companies
      where slug = 'pal-verify-existing' and is_active = true;
    end if;
  elsif tg_table_name = 'cases' then
    select verification_company_id into reference_tenant
    from public.profiles where id = new.created_by;

    if new.supervisor_id is not null then
      select verification_company_id into linked_tenant
      from public.profiles where id = new.supervisor_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Assigned Supervisor must belong to the same Verification Company.'
          using errcode = '42501';
      end if;
    end if;

    if new.verifier_id is not null then
      select verification_company_id into linked_tenant
      from public.profiles where id = new.verifier_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Assigned Verifier must belong to the same Verification Company.'
          using errcode = '42501';
      end if;
    end if;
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

    if tg_table_name = 'field_reports' or tg_table_name = 'field_report_drafts' then
      select verification_company_id into linked_tenant
      from public.profiles where id = new.verifier_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Report owner must belong to the same Verification Company as the case.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'case_verification_assignments' then
      select verification_company_id into linked_tenant
      from public.profiles where id = new.verifier_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Assigned Verifier must belong to the same Verification Company as the case.'
          using errcode = '42501';
      end if;
      select verification_company_id into linked_tenant
      from public.profiles where id = new.assigned_by;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Assigning Supervisor must belong to the same Verification Company as the case.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'case_returns' then
      select verification_company_id into linked_tenant
      from public.profiles where id = new.verifier_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Returning Verifier must belong to the same Verification Company as the case.'
          using errcode = '42501';
      end if;
      select verification_company_id into linked_tenant
      from public.profiles where id = new.supervisor_id;
      if linked_tenant is distinct from reference_tenant then
        raise exception 'Receiving Supervisor must belong to the same Verification Company as the case.'
          using errcode = '42501';
      end if;
    end if;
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

-- Super Admin can inspect photos for every tenant; tenant users remain restricted
-- to the photos and cases inside their own Verification Company.
drop policy if exists "Tenant team read field report photos" on storage.objects;
create policy "Tenant team read field report photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'field-report-photos'
  and exists (
    select 1 from public.profiles uploader
    where uploader.id::text = (storage.foldername(name))[1]
      and (
        public.is_pal_super_admin()
        or uploader.verification_company_id = public.current_verification_company_id()
      )
  )
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and (
        public.is_pal_super_admin()
        or c.verification_company_id = public.current_verification_company_id()
      )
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

drop policy if exists "Tenant team read case photos" on storage.objects;
create policy "Tenant team read case photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'case-photos'
  and exists (
    select 1 from public.profiles uploader
    where uploader.id::text = (storage.foldername(name))[1]
      and (
        public.is_pal_super_admin()
        or uploader.verification_company_id = public.current_verification_company_id()
      )
  )
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and (
        public.is_pal_super_admin()
        or c.verification_company_id = public.current_verification_company_id()
      )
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
