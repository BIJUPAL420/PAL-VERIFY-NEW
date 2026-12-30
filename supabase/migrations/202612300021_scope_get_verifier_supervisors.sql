-- Keep the existing Verifier -> Supervisor lookup inside the caller's tenant.
-- Preserve the original return signature used by the frontend.
CREATE OR REPLACE FUNCTION public.get_verifier_supervisors()
RETURNS TABLE(id uuid, full_name text, email text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT DISTINCT p.id, p.full_name, p.email
    FROM public.profiles p
    INNER JOIN public.cases c
        ON c.supervisor_id = p.id
       AND c.verification_company_id = p.verification_company_id
    INNER JOIN public.profiles verifier_profile
        ON verifier_profile.id = auth.uid()
       AND verifier_profile.role = 'verifier'
       AND verifier_profile.verification_company_id = c.verification_company_id
    WHERE c.verifier_id = auth.uid()
      AND p.role = 'supervisor'
      AND auth.uid() IS NOT NULL
      AND c.verification_company_id IS NOT NULL;
$function$;

-- SECURITY DEFINER functions are executable by PUBLIC by default unless revoked.
REVOKE ALL ON FUNCTION public.get_verifier_supervisors() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_verifier_supervisors() TO authenticated;
