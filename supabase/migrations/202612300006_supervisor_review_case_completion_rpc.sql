-- PAL VERIFY: securely complete a case after every field report is reviewed.
-- Run on active Supabase project yqqgaoacoactdsdkaaql.

CREATE OR REPLACE FUNCTION public.prevent_non_admin_case_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.status = 'Completed' THEN
    RAISE EXCEPTION 'Completed cases are locked and cannot be edited.'
      USING ERRCODE = '42501';
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admin may ONLY change Supervisor assignment.
  IF public.current_role() = 'admin'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Company may ONLY change Supervisor assignment on its own cases.
  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Assigned Supervisor may ONLY assign/change Verifier.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND (to_jsonb(NEW) - 'verifier_id' - 'updated_at')
         = (to_jsonb(OLD) - 'verifier_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- The completion RPC sets this transaction-local flag only after validating
  -- the assigned Supervisor and confirming every field report is reviewed.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed'
     AND OLD.status IS DISTINCT FROM 'Completed'
     AND current_setting('pal_verify.supervisor_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized status changes are allowed.'
    USING ERRCODE = '42501';
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_supervisor_reviewed_case(p_case_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_report_count integer;
  v_reviewed_count integer;
BEGIN
  IF auth.uid() IS NULL OR public.current_role() <> 'supervisor' THEN
    RAISE EXCEPTION 'Only an authenticated Supervisor can complete a reviewed case.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.cases c
    WHERE c.id = p_case_id AND c.supervisor_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'This case is not assigned to you.'
      USING ERRCODE = '42501';
  END IF;

  SELECT count(*), count(*) FILTER (WHERE fr.reviewed_at IS NOT NULL)
    INTO v_report_count, v_reviewed_count
  FROM public.field_reports fr
  WHERE fr.case_id = p_case_id;

  IF v_report_count = 0 OR v_report_count <> v_reviewed_count THEN
    RAISE EXCEPTION 'All field reports must be reviewed before completing this case.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('pal_verify.supervisor_completion', 'on', true);

  UPDATE public.cases
  SET status = 'Completed'
  WHERE id = p_case_id
    AND supervisor_id = auth.uid()
    AND status IS DISTINCT FROM 'Completed';

  SELECT c.status INTO v_status
  FROM public.cases c
  WHERE c.id = p_case_id AND c.supervisor_id = auth.uid();

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Assigned case was not found.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_supervisor_reviewed_case(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_supervisor_reviewed_case(uuid) TO authenticated;
