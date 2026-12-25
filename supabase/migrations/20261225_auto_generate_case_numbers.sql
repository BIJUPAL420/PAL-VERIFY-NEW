
-- Generate a unique case number automatically when a case is first created.
create sequence if not exists public.pal_case_number_seq;

create or replace function public.set_case_number()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.case_number is null or btrim(new.case_number) = '' then
    new.case_number := 'PAL-' || to_char(current_date, 'YYYY') || '-' ||
      lpad(nextval('public.pal_case_number_seq')::text, 6, '0');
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
