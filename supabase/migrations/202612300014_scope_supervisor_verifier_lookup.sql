-- Ensure the SECURITY DEFINER team lookup never returns another tenant's Verifiers.
create or replace function public.get_company_verifiers()
returns table (
  id uuid,
  full_name text,
  email text,
  role text,
  company_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  supervisor_company text;
  supervisor_tenant uuid;
begin
  select p.company_name, p.verification_company_id
    into supervisor_company, supervisor_tenant
  from public.profiles p
  where p.id = auth.uid()
    and p.role = 'supervisor';

  if supervisor_tenant is null then
    return;
  end if;

  return query
  select v.id, v.full_name, v.email, v.role, v.company_name
  from public.profiles v
  where v.role = 'verifier'
    and v.verification_company_id = supervisor_tenant
    and (
      supervisor_company is null
      or btrim(supervisor_company) = ''
      or v.company_name = supervisor_company
    )
  order by v.created_at desc;
end;
$$;

revoke all on function public.get_company_verifiers() from public;
grant execute on function public.get_company_verifiers() to authenticated;
