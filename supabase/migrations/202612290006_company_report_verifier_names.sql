-- Allow a Company to resolve the names of Verifiers who handled its own cases
-- without granting broad access to every profile row.
CREATE OR REPLACE FUNCTION public.get_company_report_verifiers()
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  role text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  company_label text;
BEGIN
  SELECT p.company_name
    INTO company_label
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.role = 'company';

  IF company_label IS NULL OR btrim(company_label) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT DISTINCT v.id, v.full_name, v.email, v.role
  FROM public.profiles v
  JOIN public.cases c ON c.verifier_id = v.id
  WHERE v.role = 'verifier'
    AND lower(btrim(coalesce(c.organization_name, ''))) = lower(btrim(company_label))
  ORDER BY v.full_name;
END;
$$;

REVOKE ALL ON FUNCTION public.get_company_report_verifiers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_company_report_verifiers() TO authenticated;
