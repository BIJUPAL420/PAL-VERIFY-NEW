CREATE OR REPLACE FUNCTION public.get_company_verifiers()
 RETURNS TABLE(id uuid, full_name text, email text, role text, company_name text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  supervisor_company text;
BEGIN
  SELECT p.company_name INTO supervisor_company
  FROM public.profiles p
  WHERE p.id = auth.uid() AND lower(trim(p.role)) = 'supervisor';

  IF NOT FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT DISTINCT v.id, v.full_name, v.email, v.role, v.company_name
  FROM public.profiles v
  WHERE lower(trim(v.role)) = 'verifier'
    AND (
      (supervisor_company IS NOT NULL AND lower(trim(v.company_name)) = lower(trim(supervisor_company)))
      OR EXISTS (
        SELECT 1
        FROM public.cases c
        JOIN public.case_verification_assignments a ON a.case_id = c.id
        WHERE c.supervisor_id = auth.uid()
          AND a.verifier_id = v.id
      )
    )
  ORDER BY v.full_name, v.email;
END;
$function$;
