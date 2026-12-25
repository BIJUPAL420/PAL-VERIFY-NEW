-- Only Admin may edit saved case details.
-- Supervisors retain permission to change assignment/status on their own cases.
create or replace function public.restrict_non_admin_case_edits()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.current_role() = 'admin' then
    return new;
  end if;

  if public.current_role() = 'supervisor'
     and old.supervisor_id = auth.uid()
     and (to_jsonb(new) - 'status' - 'verifier_id')
         = (to_jsonb(old) - 'status' - 'verifier_id') then
    return new;
  end if;

  raise exception 'Only Admin can edit saved case details.'
    using errcode = '42501';
end;
$$;

drop trigger if exists cases_admin_edit_only on public.cases;
create trigger cases_admin_edit_only
before update on public.cases
for each row
execute function public.restrict_non_admin_case_edits();

drop policy if exists "cases update permitted" on public.cases;
create policy "cases update permitted" on public.cases
for update to authenticated
using (
  public.current_role() = 'admin'
  or (public.current_role() = 'supervisor' and supervisor_id = auth.uid())
)
with check (
  public.current_role() = 'admin'
  or (public.current_role() = 'supervisor' and supervisor_id = auth.uid())
);
