-- Restrict Supervisor assignment to Verifiers in the same company.
-- Company matching is based on profiles.company_name.
create or replace function public.validate_supervisor_verifier_company()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  supervisor_company text;
  verifier_company text;
  verifier_role text;
begin
  if public.current_role() = 'supervisor'
     and new.verifier_id is distinct from old.verifier_id
     and new.verifier_id is not null then
    select company_name into supervisor_company
      from public.profiles where id = auth.uid() and role = 'supervisor';

    select company_name, role into verifier_company, verifier_role
      from public.profiles where id = new.verifier_id;

    if supervisor_company is null
       or verifier_role is distinct from 'verifier'
       or verifier_company is distinct from supervisor_company then
      raise exception 'You can assign only a Verifier from your own Company.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists cases_supervisor_verifier_company on public.cases;
create trigger cases_supervisor_verifier_company
before update of verifier_id on public.cases
for each row
execute function public.validate_supervisor_verifier_company();
