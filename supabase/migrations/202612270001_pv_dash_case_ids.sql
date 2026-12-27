-- Use the requested PV-1, PV-2, PV-3... case ID format.
-- Preserve the sequence if PV-n IDs already exist; start at PV-1 on a fresh database.
create sequence if not exists public.pal_case_number_seq minvalue 1 start with 1;

do $$
declare
  max_existing bigint;
begin
  select max((regexp_match(case_number, '^PV-([0-9]+)$'))[1]::bigint)
    into max_existing
  from public.cases
  where case_number ~ '^PV-[0-9]+$';

  if max_existing is null then
    perform setval('public.pal_case_number_seq', 1, false);
  else
    perform setval('public.pal_case_number_seq', max_existing, true);
  end if;
end $$;

create or replace function public.reserve_case_number()
returns text
language sql
security definer
set search_path = public
as $$
  select 'PV-' || nextval('public.pal_case_number_seq')::text;
$$;

revoke all on function public.reserve_case_number() from public;
grant execute on function public.reserve_case_number() to authenticated;

create or replace function public.set_case_number()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.case_number is null or btrim(new.case_number) = '' then
    new.case_number := 'PV-' || nextval('public.pal_case_number_seq')::text;
  end if;
  return new;
end;
$$;

drop trigger if exists cases_auto_case_number on public.cases;
create trigger cases_auto_case_number
before insert on public.cases
for each row execute function public.set_case_number();

create unique index if not exists cases_case_number_unique
on public.cases (case_number)
where case_number is not null and btrim(case_number) <> '';
