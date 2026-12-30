-- PAL VERIFY: flexible per-verification-type assignments and independent reports.
create table if not exists public.case_verification_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  verification_type text not null,
  verification_address text,
  verifier_id uuid not null references public.profiles(id),
  assigned_by uuid not null references public.profiles(id),
  status text not null default 'Assigned' check (status in ('Assigned','In Progress','Submitted')),
  submitted_at timestamptz,
  report_id text,
  created_at timestamptz not null default now(),
  unique(case_id, verification_type)
);
create index if not exists case_verification_assignments_verifier_idx
  on public.case_verification_assignments(verifier_id, status);
create index if not exists case_verification_assignments_case_idx
  on public.case_verification_assignments(case_id);

alter table public.field_reports add column if not exists verification_type text;
alter table public.field_reports add column if not exists assignment_id uuid references public.case_verification_assignments(id) on delete set null;

-- Preserve existing single-verifier assignments by expanding them to one row per type.
insert into public.case_verification_assignments(case_id, verification_type, verification_address, verifier_id, assigned_by, status)
select c.id, t.type_name,
       coalesce(c.verification_details->t.type_name->>'address', c.address),
       c.verifier_id, coalesce(c.supervisor_id,c.created_by),
       case when exists (
         select 1 from public.field_reports fr
         where fr.case_id=c.id and fr.verifier_id=c.verifier_id
       ) then 'Submitted' else 'Assigned' end
from public.cases c
cross join lateral unnest(
  case when coalesce(cardinality(c.verification_types),0)>0 then c.verification_types else array[c.type] end
) as t(type_name)
where c.verifier_id is not null
on conflict(case_id, verification_type) do nothing;

-- Attach legacy combined reports to each type assignment only for legacy single-verifier cases.
update public.field_reports fr
set verification_type = x.type_name,
    assignment_id = a.id
from public.cases c
cross join lateral unnest(
  case when coalesce(cardinality(c.verification_types),0)>0 then c.verification_types else array[c.type] end
) as x(type_name)
join public.case_verification_assignments a
  on a.case_id=c.id and a.verification_type=x.type_name
where fr.case_id=c.id and fr.verifier_id=a.verifier_id
  and fr.verification_type is null
  and (select count(*) from public.case_verification_assignments aa where aa.case_id=c.id)=1;

alter table public.case_verification_assignments enable row level security;
drop policy if exists "case type assignments read" on public.case_verification_assignments;
create policy "case type assignments read" on public.case_verification_assignments
for select to authenticated using (
  public.current_role()='admin'
  or (public.current_role()='supervisor' and exists(select 1 from public.cases c where c.id=case_id and c.supervisor_id=auth.uid()))
  or (public.current_role()='verifier' and verifier_id=auth.uid())
  or (public.current_role()='company' and exists(select 1 from public.cases c where c.id=case_id and (c.created_by=auth.uid() or lower(coalesce(c.organization_name,''))=lower(coalesce((select p.company_name from public.profiles p where p.id=auth.uid()),''))))
);
drop policy if exists "supervisor manage case type assignments" on public.case_verification_assignments;
create policy "supervisor manage case type assignments" on public.case_verification_assignments
for all to authenticated
using (public.current_role()='supervisor' and exists(select 1 from public.cases c where c.id=case_id and c.supervisor_id=auth.uid()))
with check (
  public.current_role()='supervisor'
  and assigned_by=auth.uid()
  and exists(select 1 from public.cases c where c.id=case_id and c.supervisor_id=auth.uid())
);

-- Verifiers can read a parent case when at least one type is assigned to them.
drop policy if exists "cases read permitted" on public.cases;
create policy "cases read permitted" on public.cases for select to authenticated
using (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and (
    verifier_id=auth.uid()
    or exists(select 1 from public.case_verification_assignments a where a.case_id=cases.id and a.verifier_id=auth.uid())
  ))
);
drop policy if exists "cases update permitted" on public.cases;
create policy "cases update permitted" on public.cases for update to authenticated
using (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and (
    verifier_id=auth.uid()
    or exists(select 1 from public.case_verification_assignments a where a.case_id=cases.id and a.verifier_id=auth.uid())
  ))
)
with check (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and (
    verifier_id=auth.uid()
    or exists(select 1 from public.case_verification_assignments a where a.case_id=cases.id and a.verifier_id=auth.uid())
  ))
);

drop policy if exists "verifier submit own assigned field report" on public.field_reports;
create policy "verifier submit own assigned field report" on public.field_reports
for insert to authenticated with check (
  public.current_role()='verifier'
  and verifier_id=auth.uid()
  and assignment_id is not null
  and exists (
    select 1 from public.case_verification_assignments a
    where a.id=assignment_id and a.case_id=field_reports.case_id
      and a.verifier_id=auth.uid()
      and a.verification_type=field_reports.verification_type
      and a.status <> 'Submitted'
  )
);

-- Status changes remain controlled: an individual submission cannot complete the parent case.
create or replace function public.prevent_non_admin_case_edit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.status='Completed' then
    raise exception 'Completed cases are locked and cannot be edited.' using errcode='42501';
  end if;
  if auth.uid() is null then return new; end if;
  if public.current_role()='admin'
     and (to_jsonb(new)-'supervisor_id'-'updated_at')=(to_jsonb(old)-'supervisor_id'-'updated_at') then return new; end if;
  if public.current_role()='company' and old.created_by=auth.uid() and new.created_by=old.created_by
     and (to_jsonb(new)-'supervisor_id'-'updated_at')=(to_jsonb(old)-'supervisor_id'-'updated_at') then return new; end if;
  if public.current_role()='supervisor' and old.supervisor_id=auth.uid() and new.supervisor_id=old.supervisor_id
     and (to_jsonb(new)-'verifier_id'-'updated_at')=(to_jsonb(old)-'verifier_id'-'updated_at') then return new; end if;
  if public.current_role()='verifier'
     and exists(select 1 from public.case_verification_assignments a where a.case_id=old.id and a.verifier_id=auth.uid())
     and new.verifier_id is not distinct from old.verifier_id
     and new.status='In Progress' and old.status='Pending'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at') then return new; end if;
  if public.current_role()='verifier'
     and exists(select 1 from public.case_verification_assignments a where a.case_id=old.id and a.verifier_id=auth.uid())
     and new.verifier_id is not distinct from old.verifier_id
     and new.status='Examin Complete' and old.status='In Progress'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at')
     and exists(select 1 from public.field_reports fr where fr.case_id=old.id and fr.verifier_id=auth.uid()) then return new; end if;
  if public.current_role()='supervisor' and old.supervisor_id=auth.uid() and new.supervisor_id=old.supervisor_id
     and new.status='Completed' and old.status='Examin Complete'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at')
     and not exists(select 1 from public.field_reports fr where fr.case_id=old.id and fr.reviewed_at is null)
     and exists(select 1 from public.field_reports fr where fr.case_id=old.id) then return new; end if;
  raise exception 'Case details are locked. Only assignment or authorized status changes are allowed.' using errcode='42501';
end; $$;

create or replace function public.start_assigned_case(p_case_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare v_status text;
begin
  if auth.uid() is null or public.current_role()<>'verifier' then raise exception 'Only an authenticated Verifier can start an examination.' using errcode='42501'; end if;
  if not exists(select 1 from public.case_verification_assignments a where a.case_id=p_case_id and a.verifier_id=auth.uid() and a.status<>'Submitted') then
    raise exception 'No pending verification type is assigned to this Verifier.' using errcode='42501';
  end if;
  update public.case_verification_assignments set status='In Progress'
   where case_id=p_case_id and verifier_id=auth.uid() and status='Assigned';
  update public.cases set status='In Progress'
   where id=p_case_id and status='Pending';
  select status into v_status from public.cases where id=p_case_id;
  return v_status;
end; $$;

create or replace function public.complete_assigned_case(p_case_id uuid)
returns text language plpgsql security definer set search_path=public as $$
declare v_status text;
begin
  if auth.uid() is null or public.current_role()<>'verifier' then raise exception 'Only an authenticated Verifier can submit examination completion.' using errcode='42501'; end if;
  if not exists(select 1 from public.case_verification_assignments a
    join public.field_reports fr on fr.assignment_id=a.id
    where a.case_id=p_case_id and a.verifier_id=auth.uid() and a.status<>'Submitted') then
    raise exception 'No newly submitted type reports were found for this Verifier.' using errcode='42501';
  end if;
  update public.case_verification_assignments a
    set status='Submitted', submitted_at=now(),
        report_id=(select coalesce(to_jsonb(fr)->>'id',to_jsonb(fr)->>'report_id') from public.field_reports fr where fr.assignment_id=a.id order by fr.submitted_at desc limit 1)
    where a.case_id=p_case_id and a.verifier_id=auth.uid() and a.status<>'Submitted'
      and exists(select 1 from public.field_reports fr where fr.assignment_id=a.id);
  if not exists(select 1 from public.case_verification_assignments a where a.case_id=p_case_id and a.status<>'Submitted') then
    update public.cases set status='Examin Complete' where id=p_case_id and status in ('Pending','In Progress');
  end if;
  select status into v_status from public.cases where id=p_case_id;
  return v_status;
end; $$;

revoke all on function public.start_assigned_case(uuid) from public;
grant execute on function public.start_assigned_case(uuid) to authenticated;
revoke all on function public.complete_assigned_case(uuid) from public;
grant execute on function public.complete_assigned_case(uuid) to authenticated;
