-- Only the Supervisor assigned to a case can read/review that case's field report.
drop policy if exists "field reports read permitted" on public.field_reports;
create policy "field reports read permitted" on public.field_reports
for select to authenticated
using (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
  or (public.current_role()='verifier' and verifier_id=auth.uid())
);

drop policy if exists "admin supervisor review field reports" on public.field_reports;
create policy "admin supervisor review field reports" on public.field_reports
for update to authenticated
using (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
)
with check (
  public.current_role()='admin'
  or (
    public.current_role()='supervisor'
    and exists (
      select 1 from public.cases c
      where c.id=case_id and c.supervisor_id=auth.uid()
    )
  )
);
