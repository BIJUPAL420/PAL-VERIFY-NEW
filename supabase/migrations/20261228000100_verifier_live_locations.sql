-- PAL VERIFY: verifier-only live GPS tracking.
-- Apply this migration to the active Supabase project (yqqgaoacoactdsdkaaql).
create table if not exists public.verifier_locations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  accuracy double precision,
  updated_at timestamptz not null default now(),
  is_tracking boolean not null default false
);

alter table public.verifier_locations enable row level security;

drop policy if exists "Verifier can read own live location" on public.verifier_locations;
create policy "Verifier can read own live location"
on public.verifier_locations for select to authenticated
using (
  auth.uid() = user_id
  or exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

drop policy if exists "Verifier can insert own live location" on public.verifier_locations;
create policy "Verifier can insert own live location"
on public.verifier_locations for insert to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'verifier'
  )
);

drop policy if exists "Verifier can update own live location" on public.verifier_locations;
create policy "Verifier can update own live location"
on public.verifier_locations for update to authenticated
using (
  auth.uid() = user_id
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'verifier'
  )
)
with check (
  auth.uid() = user_id
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'verifier'
  )
);

create index if not exists verifier_locations_tracking_updated_idx
on public.verifier_locations (is_tracking, updated_at desc);
