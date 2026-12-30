-- Preserve Employee I-card photo upload/read paths while enforcing tenant boundaries.
drop policy if exists "Tenant admin company upload case photos" on storage.objects;
create policy "Tenant admin company upload case photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'case-photos'
  and (
    (
      (storage.foldername(name))[2] like 'id-card-%'
      and public.current_role() = 'admin'
      and exists (
        select 1 from public.profiles target_profile
        where target_profile.id::text = (storage.foldername(name))[1]
          and (
            public.is_pal_super_admin()
            or target_profile.verification_company_id = public.current_verification_company_id()
          )
      )
    )
    or (
      (storage.foldername(name))[1] = auth.uid()::text
      and public.current_role() in ('admin','company')
      and exists (
        select 1 from public.profiles uploader
        where uploader.id = auth.uid()
          and uploader.verification_company_id = public.current_verification_company_id()
      )
    )
  )
);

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
            or (public.current_role() = 'company' and c.created_by = auth.uid())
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
