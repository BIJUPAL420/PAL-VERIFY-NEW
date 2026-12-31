-- Allow the Supabase anon role to complete bootstrap SELECT requests for
-- these RLS-protected tables. Their SELECT policies remain restricted to
-- authenticated users, so anon receives no rows.
grant select on table public.case_returns to anon;
grant select on table public.user_notifications to anon;

alter table public.case_returns enable row level security;
alter table public.user_notifications enable row level security;
