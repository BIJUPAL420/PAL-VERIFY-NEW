-- PAL VERIFY: Restrict Company Name changes to Admin accounts.
-- Safe to run more than once.
create or replace function public.prevent_non_admin_company_name_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.company_name is distinct from old.company_name
     and auth.uid() is not null
     and coalesce(public.current_role(), '') <> 'admin' then
    raise exception 'Only Admin can change Company Name.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_company_name_admin_only on public.profiles;
create trigger profiles_company_name_admin_only
before update of company_name on public.profiles
for each row execute function public.prevent_non_admin_company_name_change();
