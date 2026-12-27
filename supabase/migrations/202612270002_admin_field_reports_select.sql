-- Ensure Admin can read all submitted field reports.
-- Recreate as a dedicated permissive SELECT policy; this is safe to run more than once.
alter table public.field_reports enable row level security;

drop policy if exists "admin can read all field reports" on public.field_reports;
create policy "admin can read all field reports"
on public.field_reports
for select
to authenticated
using (public.current_role() = 'admin');
