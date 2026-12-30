-- Ensure the Android push-token table is present and tenant-scoped.
begin;

create table if not exists public.device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_token text not null,
  platform text not null default 'android' check (platform = 'android'),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique(user_id, device_token)
);

alter table public.device_push_tokens
  add column if not exists verification_company_id uuid references public.verification_companies(id);

update public.device_push_tokens d
   set verification_company_id = p.verification_company_id
  from public.profiles p
 where p.id = d.user_id
   and d.verification_company_id is null;

create index if not exists device_push_tokens_tenant_idx
  on public.device_push_tokens(verification_company_id);

alter table public.device_push_tokens enable row level security;

drop policy if exists "users manage own device push tokens" on public.device_push_tokens;
create policy "users manage own device push tokens"
on public.device_push_tokens for all to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists tenant_boundary_gate on public.device_push_tokens;
create policy tenant_boundary_gate
on public.device_push_tokens as restrictive
for all to authenticated
using (
  public.is_pal_super_admin()
  or verification_company_id = public.current_verification_company_id()
)
with check (
  public.is_pal_super_admin()
  or verification_company_id = public.current_verification_company_id()
);

drop trigger if exists enforce_tenant_boundary on public.device_push_tokens;
create trigger enforce_tenant_boundary
before insert or update on public.device_push_tokens
for each row execute function public.enforce_tenant_boundary();

commit;
