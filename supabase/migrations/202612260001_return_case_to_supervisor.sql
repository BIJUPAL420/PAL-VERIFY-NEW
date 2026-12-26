-- Verifier can return an assigned case to its supervisor with a private reason.
-- Only the assigned supervisor can read rows from public.case_returns.
create table if not exists public.case_returns (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  verifier_id uuid not null references auth.users(id) on delete cascade,
  supervisor_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (length(trim(reason)) > 0),
  created_at timestamptz not null default now()
);

alter table public.case_returns enable row level security;

drop policy if exists "Assigned supervisor can read case return reasons" on public.case_returns;
create policy "Assigned supervisor can read case return reasons"
on public.case_returns for select to authenticated
using (supervisor_id = auth.uid());

drop policy if exists "Verifier can add own case return reason" on public.case_returns;
create policy "Verifier can add own case return reason"
on public.case_returns for insert to authenticated
with check (verifier_id = auth.uid());

grant select, insert on public.case_returns to authenticated;

create or replace function public.return_case_to_supervisor(p_case_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.cases%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then
    raise exception 'A return reason is required';
  end if;

  select * into v_case
  from public.cases
  where id = p_case_id
  for update;

  if not found then
    raise exception 'Case not found';
  end if;

  if v_case.verifier_id is distinct from auth.uid() then
    raise exception 'You can only return a case assigned to you';
  end if;

  if v_case.supervisor_id is null then
    raise exception 'This case has no assigned supervisor';
  end if;

  if lower(coalesce(v_case.status, '')) in ('completed', 'examin complete') then
    raise exception 'A completed or submitted case cannot be returned';
  end if;

  insert into public.case_returns(case_id, verifier_id, supervisor_id, reason)
  values (p_case_id, auth.uid(), v_case.supervisor_id, trim(p_reason));

  update public.cases
  set verifier_id = null, status = 'Pending'
  where id = p_case_id;

  return jsonb_build_object('success', true);
end;
$$;

revoke all on function public.return_case_to_supervisor(uuid, text) from public;
grant execute on function public.return_case_to_supervisor(uuid, text) to authenticated;
