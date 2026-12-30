-- PAL VERIFY phase 2D: honor the selected Verification Company during signup.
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
  requested_tenant text;
begin
  requested := coalesce(
    new.raw_user_meta_data->>'requested_role',
    new.raw_user_meta_data->>'role',
    'company'
  );
  entered_code := new.raw_user_meta_data->>'company_code';
  requested_tenant := nullif(new.raw_user_meta_data->>'verification_company_id','');

  if requested_tenant is not null then
    select id into tenant_id
    from public.verification_companies
    where id::text = requested_tenant and is_active = true;
  else
    select id into tenant_id
    from public.verification_companies
    where slug = 'pal-verify-existing' and is_active = true;
  end if;

  if tenant_id is null then
    raise exception 'Selected Verification Company is invalid or inactive';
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
      raise exception 'Invalid or inactive company pass/code for the selected Verification Company';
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
