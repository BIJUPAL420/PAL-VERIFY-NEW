-- Allow each Company to read submitted reports for every case bearing its company name,
-- including cases created by Admin. Company access remains scoped to its own organization.
DROP POLICY IF EXISTS "company read organization field reports" ON public.field_reports;
CREATE POLICY "company read organization field reports"
ON public.field_reports
FOR SELECT
TO authenticated
USING (
  public.current_role() = 'company'
  AND EXISTS (
    SELECT 1
    FROM public.cases c
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE c.id = field_reports.case_id
      AND NULLIF(btrim(coalesce(p.company_name, '')), '') IS NOT NULL
      AND lower(btrim(coalesce(c.organization_name, ''))) =
          lower(btrim(coalesce(p.company_name, '')))
  )
);

-- Field report photos are stored as verifier_id/case_id/file.
-- Permit only the Company assigned to that case to create signed URLs/read photos.
DROP POLICY IF EXISTS "Company read own organization field report photos" ON storage.objects;
CREATE POLICY "Company read own organization field report photos"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'field-report-photos'
  AND public.current_role() = 'company'
  AND EXISTS (
    SELECT 1
    FROM public.cases c
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE c.id::text = (storage.foldername(name))[2]
      AND NULLIF(btrim(coalesce(p.company_name, '')), '') IS NOT NULL
      AND lower(btrim(coalesce(c.organization_name, ''))) =
          lower(btrim(coalesce(p.company_name, '')))
  )
);
