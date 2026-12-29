create table if not exists public.field_report_drafts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  verifier_id uuid not null references auth.users(id) on delete cascade,
  section_key text not null,
  findings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint field_report_drafts_case_verifier_section_key unique (case_id, verifier_id, section_key)
);

alter table public.field_report_drafts enable row level security;

drop policy if exists "Verifier reads own assigned report drafts" on public.field_report_drafts;
create policy "Verifier reads own assigned report drafts"
on public.field_report_drafts for select to authenticated
using (
  verifier_id = auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id = field_report_drafts.case_id
      and c.verifier_id = auth.uid()
  )
);

drop policy if exists "Verifier saves own assigned report drafts" on public.field_report_drafts;
create policy "Verifier saves own assigned report drafts"
on public.field_report_drafts for insert to authenticated
with check (
  verifier_id = auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id = field_report_drafts.case_id
      and c.verifier_id = auth.uid()
  )
);

drop policy if exists "Verifier updates own assigned report drafts" on public.field_report_drafts;
create policy "Verifier updates own assigned report drafts"
on public.field_report_drafts for update to authenticated
using (
  verifier_id = auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id = field_report_drafts.case_id
      and c.verifier_id = auth.uid()
  )
)
with check (
  verifier_id = auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id = field_report_drafts.case_id
      and c.verifier_id = auth.uid()
  )
);

drop policy if exists "Verifier deletes own assigned report drafts" on public.field_report_drafts;
create policy "Verifier deletes own assigned report drafts"
on public.field_report_drafts for delete to authenticated
using (
  verifier_id = auth.uid()
  and exists (
    select 1 from public.cases c
    where c.id = field_report_drafts.case_id
      and c.verifier_id = auth.uid()
  )
);

grant select, insert, update, delete on public.field_report_drafts to authenticated;
