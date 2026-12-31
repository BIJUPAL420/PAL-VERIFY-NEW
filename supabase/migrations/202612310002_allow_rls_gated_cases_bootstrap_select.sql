-- Permit the Supabase client bootstrap SELECT request to reach RLS.
-- Existing policies remain restricted to authenticated users, so anon receives no case rows.
grant select on table public.cases to anon;
alter table public.cases enable row level security;
