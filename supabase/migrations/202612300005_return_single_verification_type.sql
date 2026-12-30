-- PAL VERIFY: return one assigned verification type without returning the other types.
create or replace function public.return_case_to_supervisor_type(
  p_case_id uuid,
  p_reason text,
  p_verification_type text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.cases%rowtype;
  v_deleted_count integer := 0;
  v_remaining_count integer := 0;
  v_verifier_count integer := 0;
  v_remaining_verifier uuid;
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
    raise exception 'A completed case cannot be returned';
  end if;

  if p_verification_type is not null then
    if not exists (
      select 1
      from public.case_verification_assignments
      where case_id = p_case_id
        and verifier_id = auth.uid()
        and verification_type = p_verification_type
        and status <> 'Submitted'
    ) then
      raise exception 'This verification type is not assigned to you or has already been submitted';
    end if;

    insert into public.case_returns(case_id, verifier_id, supervisor_id, reason)
    values (
      p_case_id,
      auth.uid(),
      v_case.supervisor_id,
      'Verification Type: ' || p_verification_type || ' — ' || trim(p_reason)
    );

    delete from public.case_verification_assignments
    where case_id = p_case_id
      and verifier_id = auth.uid()
      and verification_type = p_verification_type
      and status <> 'Submitted';
    get diagnostics v_deleted_count = row_count;
  else
    -- Legacy whole-case return, when no per-type assignment exists.
    if exists (
      select 1 from public.case_verification_assignments
      where case_id = p_case_id and verifier_id = auth.uid() and status <> 'Submitted'
    ) then
      raise exception 'Select the verification type you want to return';
    end if;

    if v_case.verifier_id is distinct from auth.uid() then
      raise exception 'You can only return a case assigned to you';
    end if;

    insert into public.case_returns(case_id, verifier_id, supervisor_id, reason)
    values (p_case_id, auth.uid(), v_case.supervisor_id, trim(p_reason));

    update public.cases set verifier_id = null, status = 'Pending' where id = p_case_id;
    return jsonb_build_object('success', true, 'returned_assignments', 1);
  end if;

  select count(*), count(distinct verifier_id), min(verifier_id::text)::uuid
  into v_remaining_count, v_verifier_count, v_remaining_verifier
  from public.case_verification_assignments
  where case_id = p_case_id and status <> 'Submitted';

  update public.cases
  set verifier_id = case when v_verifier_count = 1 then v_remaining_verifier else null end
  where id = p_case_id;

  return jsonb_build_object(
    'success', true,
    'returned_assignments', v_deleted_count,
    'remaining_assignments', v_remaining_count
  );
end;
$$;

revoke all on function public.return_case_to_supervisor_type(uuid, text, text) from public;
grant execute on function public.return_case_to_supervisor_type(uuid, text, text) to authenticated;
