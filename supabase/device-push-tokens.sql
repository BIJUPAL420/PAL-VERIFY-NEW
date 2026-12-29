-- Android device push token registration for PAL VERIFY.
create table if not exists public.device_push_tokens (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 device_token text not null,
 platform text not null default 'android' check(platform='android'),
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(user_id,device_token)
);
alter table public.device_push_tokens enable row level security;
drop policy if exists "users manage own device push tokens" on public.device_push_tokens;
create policy "users manage own device push tokens" on public.device_push_tokens
for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
