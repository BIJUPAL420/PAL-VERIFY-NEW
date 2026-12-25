-- PAL VERIFY: record the exact time a Verifier completes a case.
-- Run this migration in Supabase SQL Editor.

alter table public.cases
  add column if not exists completed_at timestamptz;

-- Backfill completed cases from their submitted field report timestamp.
-- This preserves the actual verifier submission time for existing records.
update public.cases c
set completed_at = r.submitted_at
from (
  select distinct on (case_id) case_id, submitted_at
  from public.field_reports
  where submitted_at is not null
  order by case_id, submitted_at desc
) r
where c.id = r.case_id
  and c.status = 'Completed'
  and c.completed_at is null;

create index if not exists cases_completed_at_idx
  on public.cases (completed_at)
  where status = 'Completed';

create or replace function public.set_verifier_case_completed_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.status = 'Completed'
     and old.status is distinct from 'Completed'
     and public.current_role() = 'verifier'
     and new.verifier_id = auth.uid() then
    new.completed_at := coalesce(new.completed_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists set_verifier_case_completed_at on public.cases;
create trigger set_verifier_case_completed_at
before update of status on public.cases
for each row
execute function public.set_verifier_case_completed_at();
