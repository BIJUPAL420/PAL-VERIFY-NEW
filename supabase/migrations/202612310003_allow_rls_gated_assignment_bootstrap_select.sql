-- Allow PostgREST to execute the assignment bootstrap SELECT.
-- RLS remains enabled and existing authenticated-only policies restrict all rows.
grant select on table public.case_verification_assignments to anon;
alter table public.case_verification_assignments enable row level security;
