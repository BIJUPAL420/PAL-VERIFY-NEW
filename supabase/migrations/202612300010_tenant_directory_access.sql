-- PAL VERIFY phase 2A: safe tenant directory access and identity helpers.
-- This does NOT enable tenant isolation on business tables. Existing workflows
-- remain unchanged until all legacy RLS policies and storage policies are
-- replaced in a separately tested migration.

begin;

create or replace function public.current_verification_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.verification_company_id
  from public.profiles p
  where p.id = auth.uid()
  limit 1;
$$;

create or replace function public.is_tenant_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and lower(coalesce(p.role, '')) = 'admin'
      and p.verification_company_id is not null
      and not public.is_pal_super_admin()
  );
$$;

grant execute on function public.current_verification_company_id() to authenticated;
grant execute on function public.is_tenant_admin() to authenticated;

-- Tenant users can discover only their own Verification Company.
-- The PAL Super Admin can list and manage all tenants.
drop policy if exists "verification companies read own tenant or super admin"
  on public.verification_companies;
create policy "verification companies read own tenant or super admin"
on public.verification_companies
for select to authenticated
using (
  public.is_pal_super_admin()
  or id = public.current_verification_company_id()
);

drop policy if exists "verification companies super admin insert"
  on public.verification_companies;
create policy "verification companies super admin insert"
on public.verification_companies
for insert to authenticated
with check (public.is_pal_super_admin());

drop policy if exists "verification companies super admin update"
  on public.verification_companies;
create policy "verification companies super admin update"
on public.verification_companies
for update to authenticated
using (public.is_pal_super_admin())
with check (public.is_pal_super_admin());

drop policy if exists "verification companies super admin delete"
  on public.verification_companies;
create policy "verification companies super admin delete"
on public.verification_companies
for delete to authenticated
using (public.is_pal_super_admin());

commit;
