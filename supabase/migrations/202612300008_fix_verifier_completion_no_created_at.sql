-- PAL VERIFY: fix verifier completion when field_reports has no created_at column.
-- Run this migration in Supabase SQL Editor for project yqqgaoacoactdsdkaaql.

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

  UPDATE public.case_verification_assignments a
  SET status = 'Submitted',
      submitted_at = now(),
      report_id = (
        SELECT coalesce(to_jsonb(fr)->>'id', to_jsonb(fr)->>'report_id')
        FROM public.field_reports fr
        WHERE fr.assignment_id = a.id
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

  IF NOT EXISTS (
    SELECT 1
    FROM public.case_verification_assignments a
    WHERE a.case_id = p_case_id
      AND a.status <> 'Submitted'
  ) THEN
    PERFORM set_config('pal_verify.verifier_completion', 'on', true);

    UPDATE public.cases
    SET status = 'Examin Complete'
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
