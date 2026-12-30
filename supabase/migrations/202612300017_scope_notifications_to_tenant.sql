-- Keep report notifications inside the tenant that owns the case.
create or replace function public.notify_field_report_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  case_org text;
  case_label text;
  case_tenant uuid;
  event_kind text;
  event_title text;
  event_message text;
  target record;
begin
  select nullif(btrim(coalesce(c.organization_name, '')), ''),
         coalesce(c.case_number, c.id::text),
         c.verification_company_id
    into case_org, case_label, case_tenant
    from public.cases c
   where c.id = new.case_id;

  if tg_op = 'INSERT' then
    event_kind := 'field_report_submitted';
    event_title := 'New Field Report Submitted';
    event_message := 'Verifier has submitted the field report for case ' || coalesce(case_label, 'case') || '.';
  elsif tg_op = 'UPDATE'
        and old.reviewed_at is null
        and new.reviewed_at is not null then
    event_kind := 'field_report_reviewed';
    event_title := 'Supervisor Review Completed';
    event_message := 'Supervisor has completed the review for case ' || coalesce(case_label, 'case') || '.';
  else
    return new;
  end if;

  for target in
    select p.id
      from public.profiles p
     where p.verification_company_id = case_tenant
       and (
         lower(coalesce(p.role, '')) = 'admin'
         or (
           lower(coalesce(p.role, '')) = 'company'
           and case_org is not null
           and lower(btrim(coalesce(p.company_name, ''))) = lower(case_org)
         )
       )
  loop
    insert into public.user_notifications
      (user_id, case_id, report_id, kind, title, message)
    values
      (target.id, new.case_id, coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'report_id'),
       event_kind, event_title, event_message);
  end loop;

  return new;
end;
$$;
