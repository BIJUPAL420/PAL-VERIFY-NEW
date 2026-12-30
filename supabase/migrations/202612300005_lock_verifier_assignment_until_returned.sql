-- Prevent a Supervisor from changing an existing Verifier assignment.
-- A returned assignment is deleted by return_case_to_supervisor, so it can be assigned again afterward.
create or replace function public.prevent_verifier_assignment_reassignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.verifier_id is distinct from old.verifier_id then
    raise exception 'This verification type is already assigned. The Verifier must return it to the Supervisor before it can be reassigned.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_verifier_assignment_reassignment
  on public.case_verification_assignments;

create trigger prevent_verifier_assignment_reassignment
before update of verifier_id on public.case_verification_assignments
for each row
execute function public.prevent_verifier_assignment_reassignment();
