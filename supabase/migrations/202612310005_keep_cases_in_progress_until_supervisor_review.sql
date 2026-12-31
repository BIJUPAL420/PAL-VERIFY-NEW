-- Keep submitted examinations In Progress until the Supervisor completes review.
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

  IF public.current_role() = 'admin'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND (to_jsonb(NEW) - 'verifier_id' - 'updated_at')
         = (to_jsonb(OLD) - 'verifier_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Only the Verifier assigned to at least one active type may start the case.
  IF public.current_role() = 'verifier'
     AND NEW.verifier_id IS NOT DISTINCT FROM OLD.verifier_id
     AND OLD.status = 'Pending'
     AND NEW.status = 'In Progress'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1
       FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id
         AND a.verifier_id = auth.uid()
         AND a.status IN ('Assigned', 'In Progress')
     ) THEN
    RETURN NEW;
  END IF;

  -- Supervisor completion is allowed only through the controlled RPC.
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

  -- Verifier submission keeps the case In Progress until Supervisor review.
  IF public.current_role() = 'verifier'
     AND NEW.verifier_id IS NOT DISTINCT FROM OLD.verifier_id
     AND NEW.status = 'In Progress'
     AND OLD.status IN ('Pending', 'In Progress')
     AND current_setting('pal_verify.verifier_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1 FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id AND a.verifier_id = auth.uid() AND a.status = 'Submitted'
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id AND a.status <> 'Submitted'
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized status changes are allowed.'
    USING ERRCODE = '42501';
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_assigned_case(p_case_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR public.current_role() <> 'verifier' THEN
    RAISE EXCEPTION 'Only an authenticated Verifier can submit examination completion.'
      USING ERRCODE = '42501';
  END IF;

  -- Require at least one newly submitted report belonging to this Verifier.
  IF NOT EXISTS (
    SELECT 1
    FROM public.case_verification_assignments a
    JOIN public.field_reports fr ON fr.assignment_id = a.id
    WHERE a.case_id = p_case_id
      AND a.verifier_id = auth.uid()
      AND a.status <> 'Submitted'
      AND fr.verifier_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'No newly submitted type reports were found for this Verifier.'
      USING ERRCODE = '42501';
  END IF;

  -- Mark only this Verifier's assigned types as submitted.
  UPDATE public.case_verification_assignments a
  SET status = 'Submitted',
      submitted_at = now(),
      report_id = (
        SELECT coalesce(to_jsonb(fr)->>'id', to_jsonb(fr)->>'report_id')
        FROM public.field_reports fr
        WHERE fr.assignment_id = a.id
        ORDER BY fr.submitted_at DESC NULLS LAST, fr.created_at DESC NULLS LAST
        LIMIT 1
      )
  WHERE a.case_id = p_case_id
    AND a.verifier_id = auth.uid()
    AND a.status <> 'Submitted'
    AND EXISTS (
      SELECT 1
      FROM public.field_reports fr
      WHERE fr.assignment_id = a.id
        AND fr.verifier_id = auth.uid()
    );

  -- Parent case changes only after every type assignment is submitted.
  IF NOT EXISTS (
    SELECT 1
    FROM public.case_verification_assignments a
    WHERE a.case_id = p_case_id
      AND a.status <> 'Submitted'
  ) THEN
    PERFORM set_config('pal_verify.verifier_completion', 'on', true);

    UPDATE public.cases
    SET status = 'In Progress'
    WHERE id = p_case_id
      AND status IN ('Pending', 'In Progress');
  END IF;

  SELECT c.status INTO v_status
  FROM public.cases c
  WHERE c.id = p_case_id;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Case was not found.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_assigned_case(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_assigned_case(uuid) TO authenticated;
