-- Pal Verify database schema. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.company_codes (
  code text primary key,
  company_name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'company' check (role in ('admin','company','supervisor','verifier')),
  company_name text,
  created_at timestamptz not null default now()
);

-- Admin-assigned employee number shown on identity cards.
alter table public.profiles add column if not exists employee_id text;
create unique index if not exists profiles_employee_id_unique
  on public.profiles (employee_id)
  where employee_id is not null and btrim(employee_id) <> '';

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  case_number text,
  customer_name text not null,
  phone text,
  type text not null,
  address text,
  notes text,
  status text not null default 'Pending' check(status in ('Pending','In Progress','Completed','Rejected')),
  created_by uuid not null references public.profiles(id),
  assigned_to uuid references public.profiles(id),
  supervisor_id uuid references public.profiles(id),
  verifier_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Safe migration for databases where the cases table already exists.
alter table public.cases add column if not exists supervisor_id uuid references public.profiles(id);
alter table public.cases add column if not exists verifier_id uuid references public.profiles(id);
alter table public.cases add column if not exists verification_types text[] not null default '{}';
alter table public.cases add column if not exists triage text;
alter table public.cases add column if not exists case_photo_paths text[] not null default '{}';
update public.cases set verification_types=array[type] where coalesce(cardinality(verification_types),0)=0 and type is not null;

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  action text not null check(action in ('Check In','Check Out')),
  marked_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- Keep existing attendance records; new records start as Pending.
alter table public.attendance
  add column if not exists approval_status text not null default 'Pending';

do $ begin
  alter table public.attendance
    add constraint attendance_approval_status_check
    check (approval_status in ('Pending','Approved','Rejected'));
exception when duplicate_object then null;
end $;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $
declare
  requested text;
  entered_code text;
  company text;
begin
  requested := coalesce(
    new.raw_user_meta_data->>'requested_role',
    new.raw_user_meta_data->>'role',
    'company'
  );
  entered_code := new.raw_user_meta_data->>'company_code';

  if requested not in ('company', 'supervisor', 'verifier') then
    raise exception 'Invalid account role';
  end if;

  if requested = 'company' then
    select company_name into company
    from public.company_codes
    where code = entered_code and active = true;

    if company is null then
      raise exception 'Invalid or inactive company pass/code';
    end if;
  end if;

  insert into public.profiles(id, email, full_name, role, company_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    requested,
    company
  );

  return new;
end;
$;

drop trigger if exists on_auth_user_created_pal_verify on auth.users;
create trigger on_auth_user_created_pal_verify after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.cases enable row level security;
alter table public.attendance enable row level security;
alter table public.company_codes enable row level security;

create or replace function public.current_role()
returns text language sql stable security definer set search_path=public as $$
 select role from public.profiles where id=auth.uid()
$$;

create or replace function public.is_admin_or_supervisor()
returns boolean language sql stable security definer set search_path=public as $$
 select coalesce(public.current_role() in ('admin','supervisor'),false)
$$;

drop policy if exists "profile read own or managers" on public.profiles;
drop policy if exists "profile assignment lookup" on public.profiles;
create policy "profile read own or managers" on public.profiles for select to authenticated
using (id=auth.uid() or public.current_role() in ('admin','supervisor'));
create policy "profile assignment lookup" on public.profiles for select to authenticated
using (
  (public.current_role()='company' and role='supervisor')
  or (public.current_role()='supervisor' and role='verifier')
);
drop policy if exists "profile update own basic" on public.profiles;
create policy "profile update own basic" on public.profiles for update to authenticated
using (id=auth.uid() or public.current_role()='admin')
with check (id=auth.uid() or public.current_role()='admin');

-- Only Admin users may change a profile's company_name.
-- This trigger also protects against direct Supabase API updates.
create or replace function public.prevent_non_admin_company_name_change()
returns trigger
language plpgsql
set search_path = public
as $
begin
  if new.company_name is distinct from old.company_name
     and auth.uid() is not null
     and coalesce(public.current_role(), '') <> 'admin' then
    raise exception 'Only Admin can change Company Name.'
      using errcode = '42501';
  end if;
  return new;
end;
$;

drop trigger if exists profiles_company_name_admin_only on public.profiles;
create trigger profiles_company_name_admin_only
before update of company_name on public.profiles
for each row execute function public.prevent_non_admin_company_name_change();

drop policy if exists "cases read permitted" on public.cases;
drop policy if exists "cases create company managers" on public.cases;
drop policy if exists "cases update permitted" on public.cases;
drop policy if exists "cases delete managers" on public.cases;
create policy "cases read permitted" on public.cases for select to authenticated
using (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and verifier_id=auth.uid())
);
create policy "cases create company managers" on public.cases for insert to authenticated
with check (created_by=auth.uid() and public.current_role() in ('admin','company'));
create policy "cases update permitted" on public.cases for update to authenticated
using (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and verifier_id=auth.uid())
)
with check (
  public.current_role()='admin'
  or (public.current_role()='company' and created_by=auth.uid())
  or (public.current_role()='supervisor' and supervisor_id=auth.uid())
  or (public.current_role()='verifier' and verifier_id=auth.uid())
);
create policy "cases delete managers" on public.cases for delete to authenticated
using (public.current_role()='admin' or (public.current_role()='company' and created_by=auth.uid()));

drop policy if exists "attendance read own or admin" on public.attendance;
create policy "attendance read own or admin" on public.attendance for select to authenticated
using (user_id=auth.uid() or public.current_role()='admin');
drop policy if exists "attendance insert own" on public.attendance;
create policy "attendance insert own" on public.attendance for insert to authenticated
with check (user_id=auth.uid());
drop policy if exists "attendance admin review" on public.attendance;
create policy "attendance admin review" on public.attendance for update to authenticated
using (public.current_role()='admin')
with check (public.current_role()='admin');
drop policy if exists "company codes admin only" on public.company_codes;
create policy "company codes admin only" on public.company_codes for all to authenticated
using (public.current_role()='admin') with check (public.current_role()='admin');


-- Field report permissions: allow assigned Verifiers to submit reports,
-- and allow Admin/Supervisor to review them.
alter table public.field_reports enable row level security;

drop policy if exists "field reports read permitted" on public.field_reports;
-- Explicit Admin read access for every submitted field report.
-- Kept as a separate permissive policy so other role filters cannot hide Admin rows.
drop policy if exists "field reports admin read all" on public.field_reports;
create policy "field reports admin read all" on public.field_reports
for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and lower(trim(coalesce(p.role,''))) = 'admin'
  )
);

create policy "field reports read permitted" on public.field_reports
for select to authenticated
using (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
  or (
    public.current_role()='company'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.created_by=auth.uid()
    )
  )
  or (public.current_role()='verifier' and verifier_id=auth.uid())
);

drop policy if exists "verifier submit own assigned field report" on public.field_reports;
create policy "verifier submit own assigned field report" on public.field_reports
for insert to authenticated
with check (
  public.current_role()='verifier'
  and verifier_id=auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id=case_id
      and c.verifier_id=auth.uid()
  )
);

drop policy if exists "admin supervisor review field reports" on public.field_reports;
create policy "admin supervisor review field reports" on public.field_reports
for update to authenticated
using (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
)
with check (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
);

-- Private storage for Verifier field-visit photos.
alter table if exists public.field_reports
  add column if not exists photo_paths text[] not null default '{}';

insert into storage.buckets (id, name, public)
values ('field-report-photos', 'field-report-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "Verifier upload own field report photos" on storage.objects;
create policy "Verifier upload own field report photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'field-report-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.current_role() = 'verifier'
);

drop policy if exists "Team read field report photos" on storage.objects;
create policy "Team read field report photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'field-report-photos'
  and (
    public.current_role() in ('admin','supervisor')
    or (
      public.current_role() = 'verifier'
      and (storage.foldername(name))[1] = auth.uid()::text
    )
  )
);


-- Private storage for images attached to cases created by Admin or Company.
insert into storage.buckets (id, name, public)
values ('case-photos', 'case-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "Admin and company upload case photos" on storage.objects;
create policy "Admin and company upload case photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'case-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.current_role() in ('admin','company')
);

drop policy if exists "Authorized team read case photos" on storage.objects;
create policy "Authorized team read case photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'case-photos'
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and (
        public.current_role() = 'admin'
        or (public.current_role() = 'company' and c.created_by = auth.uid() and (storage.foldername(name))[1] = auth.uid()::text)
        or (public.current_role() = 'supervisor' and c.supervisor_id = auth.uid())
      )
  )
);

-- After the first account is registered, promote its profile to admin from SQL Editor:
-- update public.profiles set role='admin' where email='YOUR_ADMIN_EMAIL';
-- Add valid company passcodes as admin:
-- insert into public.company_codes(code,company_name) values ('PAL-COMPANY-001','Your Company');


alter table public.cases add column if not exists product_name text;


-- Generate a unique case number automatically when a case is first created.
create sequence if not exists public.pal_case_number_seq;

create or replace function public.set_case_number()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.case_number is null or btrim(new.case_number) = '' then
    new.case_number := 'PV-' ||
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


-- Store the short product code entered beside the automatic company name.
alter table public.cases add column if not exists product_code text;


-- Reserve the next Case Number as soon as the New Case form opens.
create or replace function public.reserve_case_number()
returns text
language sql
security definer
set search_path = public
as $$
  select 'PV' || lpad(nextval('public.pal_case_number_seq')::text, 5, '0');
$$;
revoke all on function public.reserve_case_number() from public;
grant execute on function public.reserve_case_number() to authenticated;

-- Keep the same PV00001 format for any case created without a pre-reserved number.
create or replace function public.set_case_number()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.case_number is null or btrim(new.case_number) = '' then
    new.case_number := 'PV' || lpad(nextval('public.pal_case_number_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;


-- Company contact details maintained by Admin and printed on employee I-Cards.
alter table public.profiles add column if not exists company_email text;
alter table public.profiles add column if not exists company_phone text;
