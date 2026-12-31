-- Permit a Supervisor to assign a verifier explicitly selected for the same case.
-- This supports verifier-returned cases even when profile company_name is unset
-- or differs from the supervisor's company, while preserving role validation.
CREATE OR REPLACE FUNCTION public.validate_supervisor_verifier_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  supervisor_company text;
  supervisor_role text;
  verifier_company text;
  verifier_role text;
  verifier_is_assigned_for_case boolean := false;
BEGIN
  IF NEW.verifier_id IS DISTINCT FROM OLD.verifier_id AND NEW.verifier_id IS NOT NULL THEN
    SELECT p.company_name, p.role
      INTO supervisor_company, supervisor_role
      FROM public.profiles p
     WHERE p.id = auth.uid();

    IF lower(trim(coalesce(supervisor_role, ''))) = 'supervisor' THEN
      SELECT p.company_name, p.role
        INTO verifier_company, verifier_role
        FROM public.profiles p
       WHERE p.id = NEW.verifier_id;

      SELECT EXISTS (
        SELECT 1
          FROM public.case_verification_assignments a
         WHERE a.case_id = NEW.id
           AND a.verifier_id = NEW.verifier_id
           AND a.assigned_by = auth.uid()
      ) INTO verifier_is_assigned_for_case;

      IF lower(trim(coalesce(verifier_role, ''))) <> 'verifier'
         OR NOT (
           (supervisor_company IS NOT NULL
            AND lower(trim(coalesce(verifier_company, ''))) = lower(trim(supervisor_company)))
           OR verifier_is_assigned_for_case
         ) THEN
        RAISE EXCEPTION 'You can assign only a Verifier from your own Company or a Verifier explicitly assigned to this case.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
