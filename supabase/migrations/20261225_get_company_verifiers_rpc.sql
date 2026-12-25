-- Securely return only Verifiers belonging to the logged-in Supervisor's company.
CREATE OR REPLACE FUNCTION public.get_company_verifiers()
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  role text,
  company_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  supervisor_company text;
BEGIN
  SELECT p.company_name
    INTO supervisor_company
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.role = 'supervisor';

  IF supervisor_company IS NULL OR btrim(supervisor_company) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT v.id, v.full_name, v.email, v.role, v.company_name
  FROM public.profiles v
  WHERE v.role = 'verifier'
    AND v.company_name = supervisor_company
  ORDER BY v.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_company_verifiers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_company_verifiers() TO authenticated;
