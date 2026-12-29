-- Allow Company users to read cases belonging to their own company,
-- including cases originally created by Admin. This is required for the
-- Field Reports page to map reports to cases and download final PDFs.
DROP POLICY IF EXISTS "cases read permitted" ON public.cases;
CREATE POLICY "cases read permitted" ON public.cases
FOR SELECT TO authenticated
USING (
  public.current_role() = 'admin'
  OR (
    public.current_role() = 'company'
    AND (
      created_by = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND NULLIF(btrim(coalesce(p.company_name, '')), '') IS NOT NULL
          AND lower(btrim(coalesce(cases.organization_name, ''))) =
              lower(btrim(coalesce(p.company_name, '')))
      )
    )
  )
  OR (public.current_role() = 'supervisor' AND supervisor_id = auth.uid())
  OR (public.current_role() = 'verifier' AND verifier_id = auth.uid())
);
