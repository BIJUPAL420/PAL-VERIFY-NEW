-- Allow a Company to view cases assigned to its organization by Admin.
-- Case creator remains the Admin; the selected Company is stored in organization_name.
DROP POLICY IF EXISTS "company read organization cases" ON public.cases;
CREATE POLICY "company read organization cases"
ON public.cases
FOR SELECT
TO authenticated
USING (
  public.current_role() = 'company'
  AND EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND lower(btrim(coalesce(p.company_name, ''))) =
          lower(btrim(coalesce(cases.organization_name, '')))
      AND btrim(coalesce(p.company_name, '')) <> ''
  )
);