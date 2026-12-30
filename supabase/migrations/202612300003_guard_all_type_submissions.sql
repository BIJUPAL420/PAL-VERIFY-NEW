-- Tighten the direct status-update guard: every assigned type must be submitted
-- before a Verifier can move the parent case into Supervisor review.
create or replace function public.prevent_non_admin_case_edit()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if old.status='Completed' then
    raise exception 'Completed cases are locked and cannot be edited.' using errcode='42501';
  end if;
  if auth.uid() is null then return new; end if;
  if public.current_role()='admin'
     and (to_jsonb(new)-'supervisor_id'-'updated_at')=(to_jsonb(old)-'supervisor_id'-'updated_at') then return new; end if;
  if public.current_role()='company' and old.created_by=auth.uid() and new.created_by=old.created_by
     and (to_jsonb(new)-'supervisor_id'-'updated_at')=(to_jsonb(old)-'supervisor_id'-'updated_at') then return new; end if;
  if public.current_role()='supervisor' and old.supervisor_id=auth.uid() and new.supervisor_id=old.supervisor_id
     and (to_jsonb(new)-'verifier_id'-'updated_at')=(to_jsonb(old)-'verifier_id'-'updated_at') then return new; end if;
  if public.current_role()='verifier'
     and exists(select 1 from public.case_verification_assignments a where a.case_id=old.id and a.verifier_id=auth.uid())
     and new.verifier_id is not distinct from old.verifier_id
     and new.status='In Progress' and old.status='Pending'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at') then return new; end if;
  if public.current_role()='verifier'
     and exists(select 1 from public.case_verification_assignments a where a.case_id=old.id and a.verifier_id=auth.uid())
     and new.verifier_id is not distinct from old.verifier_id
     and new.status='Examin Complete' and old.status='In Progress'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at')
     and not exists(select 1 from public.case_verification_assignments a where a.case_id=old.id and a.status<>'Submitted')
     and exists(select 1 from public.field_reports fr where fr.case_id=old.id and fr.verifier_id=auth.uid()) then return new; end if;
  if public.current_role()='supervisor' and old.supervisor_id=auth.uid() and new.supervisor_id=old.supervisor_id
     and new.status='Completed' and old.status='Examin Complete'
     and (to_jsonb(new)-'status'-'updated_at')=(to_jsonb(old)-'status'-'updated_at')
     and not exists(select 1 from public.field_reports fr where fr.case_id=old.id and fr.reviewed_at is null)
     and exists(select 1 from public.field_reports fr where fr.case_id=old.id) then return new; end if;
  raise exception 'Case details are locked. Only assignment or authorized status changes are allowed.' using errcode='42501';
end; $$;
