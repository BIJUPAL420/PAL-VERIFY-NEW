-- Hide the protected Super Admin identity from tenant profile lists and
-- prevent tenant Admins from promoting accounts to the tenant Admin role.
begin;

create or replace function public.is_pal_super_admin_profile(p_user_id uuid)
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
    where u.id = p_user_id
      and lower(coalesce(u.email, '')) = 'bijupalacc@gmail.com'
      and lower(coalesce(p.role, '')) = 'admin'
  );
$$;

revoke all on function public.is_pal_super_admin_profile(uuid) from public;
grant execute on function public.is_pal_super_admin_profile(uuid) to authenticated;

drop policy if exists tenant_boundary_gate on public.profiles;
create policy tenant_boundary_gate
on public.profiles as restrictive
for all to authenticated
using (
  public.is_pal_super_admin()
  or (
    verification_company_id = public.current_verification_company_id()
    and not public.is_pal_super_admin_profile(id)
  )
)
with check (
  public.is_pal_super_admin()
  or (
    verification_company_id = public.current_verification_company_id()
    and not public.is_pal_super_admin_profile(id)
  )
);

create or replace function public.prevent_tenant_admin_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or new.role is not distinct from old.role then
    return new;
  end if;

  if public.is_pal_super_admin() then
    if old.id = auth.uid() then
      raise exception 'The protected Super Admin role cannot be changed.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if public.current_role() <> 'admin' then
    raise exception 'Only your Verification Company Admin can change account roles.'
      using errcode = '42501';
  end if;

  if old.role = 'admin' or new.role = 'admin'
     or new.role not in ('company','supervisor','verifier') then
    raise exception 'Only the Super Admin can create or change a Verification Company Admin.'
      using errcode = '42501';
  end if;

  if old.verification_company_id is distinct from public.current_verification_company_id()
     or new.verification_company_id is distinct from public.current_verification_company_id() then
    raise exception 'You cannot change roles outside your Verification Company.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_tenant_admin_role_escalation on public.profiles;
create trigger prevent_tenant_admin_role_escalation
before update of role on public.profiles
for each row execute function public.prevent_tenant_admin_role_escalation();

commit;
