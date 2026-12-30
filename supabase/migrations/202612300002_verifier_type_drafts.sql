-- Permissions and draft storage for per-type Verifier work.
grant select, insert, update, delete on public.case_verification_assignments to authenticated;

create table if not exists public.field_report_drafts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  verifier_id uuid not null references public.profiles(id) on delete cascade,
  section_key text not null,
  findings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique(case_id, verifier_id, section_key)
);
alter table public.field_report_drafts enable row level security;
drop policy if exists "verifier manage assigned type drafts" on public.field_report_drafts;
create policy "verifier manage assigned type drafts" on public.field_report_drafts
for all to authenticated
using (
  public.current_role()='verifier'
  and verifier_id=auth.uid()
  and exists (
    select 1 from public.case_verification_assignments a
    where a.case_id=field_report_drafts.case_id
      and a.verifier_id=auth.uid()
      and regexp_replace(lower(a.verification_type),'[^a-z0-9]+','_','g')=section_key
      and a.status<>'Submitted'
  )
)
with check (
  public.current_role()='verifier'
  and verifier_id=auth.uid()
  and exists (
    select 1 from public.case_verification_assignments a
    where a.case_id=field_report_drafts.case_id
      and a.verifier_id=auth.uid()
      and regexp_replace(lower(a.verification_type),'[^a-z0-9]+','_','g')=section_key
      and a.status<>'Submitted'
  )
);
grant select, insert, update, delete on public.field_report_drafts to authenticated;
