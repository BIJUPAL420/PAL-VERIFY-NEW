-- Fixed monthly salary settings and immutable monthly salary-slip snapshots.
create table if not exists public.employee_salary (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  monthly_salary numeric(12,2) not null default 0 check (monthly_salary >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.salary_slips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  employee_name text not null,
  employee_role text not null check (employee_role in ('supervisor','verifier')),
  salary_month date not null,
  monthly_salary numeric(12,2) not null check (monthly_salary >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  net_salary numeric(12,2) not null check (net_salary >= 0),
  issued_at timestamptz not null default now(),
  unique(user_id,salary_month)
);
alter table public.employee_salary enable row level security;
alter table public.salary_slips enable row level security;
drop policy if exists "Admin manages employee salaries" on public.employee_salary;
create policy "Admin manages employee salaries" on public.employee_salary
for all to authenticated using (public.current_role()='admin')
with check (public.current_role()='admin');
drop policy if exists "Admin manages salary slips" on public.salary_slips;
create policy "Admin manages salary slips" on public.salary_slips
for all to authenticated using (public.current_role()='admin')
with check (public.current_role()='admin');
drop policy if exists "Employees read own salary slips" on public.salary_slips;
create policy "Employees read own salary slips" on public.salary_slips
for select to authenticated using (user_id=auth.uid() and public.current_role() in ('supervisor','verifier'));
