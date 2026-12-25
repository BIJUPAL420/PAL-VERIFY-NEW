-- PAL VERIFY: allow the assigned Verifier to change ONLY status to Completed
-- after a field report has been saved. All case details remain locked.
-- Run this migration in Supabase project yqqgaoacoactdsdkaaql.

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

  -- Assigned Verifier may ONLY set status to Completed after saving a report.
  IF public.current_role() = 'verifier'
     AND OLD.verifier_id = auth.uid()
     AND NEW.verifier_id = OLD.verifier_id
     AND NEW.status = 'Completed'
     AND OLD.status IS DISTINCT FROM 'Completed'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1
       FROM public.field_reports fr
       WHERE fr.case_id = OLD.id
         AND fr.verifier_id = auth.uid()
     ) THEN
    RETURN NEW;
  END IF;

  -- Assigned Supervisor may mark Completed only after reviewing the report.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed'
     AND OLD.status IS DISTINCT FROM 'Completed'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1
       FROM public.field_reports fr
       WHERE fr.case_id = OLD.id
         AND fr.reviewed_by = auth.uid()
         AND fr.reviewed_at IS NOT NULL
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized completion is allowed.'
    USING ERRCODE = '42501';
END;
$function$;

-- Trusted RPC: verifier can complete only their own assigned case after a report exists.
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
    RAISE EXCEPTION 'Only an authenticated Verifier can complete an assigned case.'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.cases c
    JOIN public.field_reports fr ON fr.case_id = c.id
    WHERE c.id = p_case_id
      AND c.verifier_id = auth.uid()
      AND fr.verifier_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'No submitted field report found for this assigned case.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.cases
  SET status = 'Completed'
  WHERE id = p_case_id
    AND verifier_id = auth.uid()
    AND status IS DISTINCT FROM 'Completed';

  SELECT status INTO v_status
  FROM public.cases
  WHERE id = p_case_id
    AND verifier_id = auth.uid();

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Assigned case was not found.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_assigned_case(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_assigned_case(uuid) TO authenticated;
