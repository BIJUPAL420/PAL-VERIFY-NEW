-- PAL VERIFY case status workflow (self-contained status constraint)
-- Keep existing statuses and permit the verifier handoff state.
ALTER TABLE public.cases
  DROP CONSTRAINT IF EXISTS cases_status_check;

ALTER TABLE public.cases
  ADD CONSTRAINT cases_status_check
  CHECK (status = ANY (ARRAY[
    'Pending'::text,
    'In Progress'::text,
    'Examin Complete'::text,
    'Completed'::text,
    'Rejected'::text
  ]));

-- PAL VERIFY case status workflow:
-- Pending -> In Progress when assigned Verifier opens examination
-- In Progress -> Examin Complete when Verifier submits report
-- Examin Complete -> Completed only after Supervisor review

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

  -- Verifier may start only their own Pending case.
  IF public.current_role() = 'verifier'
     AND OLD.verifier_id = auth.uid()
     AND NEW.verifier_id = OLD.verifier_id
     AND OLD.status = 'Pending'
     AND NEW.status = 'In Progress'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND NOT EXISTS (
       SELECT 1 FROM public.field_reports fr
       WHERE fr.case_id = OLD.id AND fr.verifier_id = auth.uid()
     ) THEN
    RETURN NEW;
  END IF;

  -- Verifier may mark examination complete only after saving their report.
  IF public.current_role() = 'verifier'
     AND OLD.verifier_id = auth.uid()
     AND NEW.verifier_id = OLD.verifier_id
     AND NEW.status = 'Examin Complete'
     AND OLD.status IN ('Pending','In Progress')
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1 FROM public.field_reports fr
       WHERE fr.case_id = OLD.id AND fr.verifier_id = auth.uid()
     ) THEN
    RETURN NEW;
  END IF;

  -- Supervisor may mark Complete only after reviewing the report.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed'
     AND OLD.status = 'Examin Complete'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1 FROM public.field_reports fr
       WHERE fr.case_id = OLD.id
         AND fr.reviewed_by = auth.uid()
         AND fr.reviewed_at IS NOT NULL
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized status changes are allowed.'
    USING ERRCODE = '42501';
END;
$function$;

-- Secure RPC to start examination.
CREATE OR REPLACE FUNCTION public.start_assigned_case(p_case_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
BEGIN
  IF auth.uid() IS NULL OR public.current_role() <> 'verifier' THEN
    RAISE EXCEPTION 'Only an authenticated Verifier can start an examination.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.cases
  SET status = 'In Progress'
  WHERE id = p_case_id
    AND verifier_id = auth.uid()
    AND status = 'Pending'
    AND NOT EXISTS (
      SELECT 1 FROM public.field_reports fr
      WHERE fr.case_id = p_case_id AND fr.verifier_id = auth.uid()
    );

  SELECT status INTO v_status
  FROM public.cases
  WHERE id = p_case_id AND verifier_id = auth.uid();

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Assigned case was not found.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_status;
END;
$function$;

-- Secure RPC: after a report exists, verifier can set Examin Complete.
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
  SET status = 'Examin Complete'
  WHERE id = p_case_id
    AND verifier_id = auth.uid()
    AND status IN ('Pending','In Progress');

  SELECT status INTO v_status
  FROM public.cases
  WHERE id = p_case_id AND verifier_id = auth.uid();

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Assigned case was not found.'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.start_assigned_case(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_assigned_case(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.complete_assigned_case(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_assigned_case(uuid) TO authenticated;

-- Repair existing submitted reports whose case still shows Pending/In Progress.
UPDATE public.cases c
SET status = 'Examin Complete'
WHERE c.status IN ('Pending','In Progress')
  AND EXISTS (
    SELECT 1 FROM public.field_reports fr
    WHERE fr.case_id = c.id
      AND fr.verifier_id = c.verifier_id
  );
