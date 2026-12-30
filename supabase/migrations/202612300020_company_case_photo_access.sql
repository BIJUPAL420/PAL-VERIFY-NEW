-- Preserve Company access to Admin-created cases for the same client company.
drop policy if exists "Tenant team read case photos" on storage.objects;
create policy "Tenant team read case photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'case-photos'
  and (
    (
      (storage.foldername(name))[2] like 'id-card-%'
      and exists (
        select 1 from public.profiles photo_owner
        where photo_owner.id::text = (storage.foldername(name))[1]
          and (
            public.is_pal_super_admin()
            or photo_owner.verification_company_id = public.current_verification_company_id()
          )
          and (
            public.is_pal_super_admin()
            or public.current_role() = 'admin'
            or photo_owner.id = auth.uid()
          )
      )
    )
    or (
      exists (
        select 1 from public.profiles uploader
        where uploader.id::text = (storage.foldername(name))[1]
          and (
            public.is_pal_super_admin()
            or uploader.verification_company_id = public.current_verification_company_id()
          )
      )
      and exists (
        select 1 from public.cases c
        where c.id::text = (storage.foldername(name))[2]
          and (
            public.is_pal_super_admin()
            or c.verification_company_id = public.current_verification_company_id()
          )
          and (
            public.is_pal_super_admin()
            or public.current_role() = 'admin'
            or (
              public.current_role() = 'company'
              and (
                c.created_by = auth.uid()
                or lower(btrim(coalesce(c.organization_name,''))) = lower(btrim(coalesce(
                  (select p.company_name from public.profiles p where p.id = auth.uid()), ''
                )))
              )
            )
            or (public.current_role() = 'supervisor' and c.supervisor_id = auth.uid())
            or (public.current_role() = 'verifier' and (
              c.verifier_id = auth.uid()
              or exists (
                select 1 from public.case_verification_assignments a
                where a.case_id = c.id and a.verifier_id = auth.uid()
              )
            ))
          )
      )
    )
  )
);
