-- PAL VERIFY: allow a Verifier to return only the verification type(s) assigned to them.
-- Supports per-type assignments and legacy single-verifier cases.

create or replace function public.return_case_to_supervisor(p_case_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.cases%rowtype;
  v_assignment_count integer := 0;
  v_deleted_count integer := 0;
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
  if v_case.supervisor_id is null then
    raise exception 'This case has no assigned supervisor';
  end if;
  if lower(coalesce(v_case.status, '')) in ('completed', 'examin complete') then
    raise exception 'A completed or submitted case cannot be returned';
  end if;

  select count(*) into v_assignment_count
  from public.case_verification_assignments
  where case_id = p_case_id
    and verifier_id = auth.uid()
    and status <> 'Submitted';

  if v_assignment_count > 0 then
    insert into public.case_returns(case_id, verifier_id, supervisor_id, reason)
    values (p_case_id, auth.uid(), v_case.supervisor_id, trim(p_reason));

    delete from public.case_verification_assignments
    where case_id = p_case_id
      and verifier_id = auth.uid()
      and status <> 'Submitted';
    get diagnostics v_deleted_count = row_count;

    return jsonb_build_object('success', true, 'returned_assignments', v_deleted_count);
  end if;

  -- Legacy single-verifier case support.
  if v_case.verifier_id is distinct from auth.uid() then
    raise exception 'You can only return a case assigned to you';
  end if;

  insert into public.case_returns(case_id, verifier_id, supervisor_id, reason)
  values (p_case_id, auth.uid(), v_case.supervisor_id, trim(p_reason));

  update public.cases
  set verifier_id = null, status = 'Pending'
  where id = p_case_id;

  return jsonb_build_object('success', true, 'returned_assignments', 1);
end;
$$;

revoke all on function public.return_case_to_supervisor(uuid, text) from public;
grant execute on function public.return_case_to_supervisor(uuid, text) to authenticated;
