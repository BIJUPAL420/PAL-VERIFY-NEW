-- Allow only the Supervisor or Verifier assigned to a case to read its uploaded case photos.
-- The case itself remains protected by the existing cases RLS policies.
drop policy if exists "Assigned staff can view case photos" on storage.objects;

create policy "Assigned staff can view case photos"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'case-photos'
  and exists (
    select 1
    from public.cases c
    where
      (c.supervisor_id = auth.uid() or c.verifier_id = auth.uid())
      and (
        coalesce(c.case_photo_paths, '[]'::jsonb) @> jsonb_build_array(name)
        or c.employee_photo_path = name
        or exists (
          select 1
          from jsonb_each(coalesce(c.verification_details, '{}'::jsonb)) as detail(type, value)
          where coalesce(detail.value->'photo_paths', '[]'::jsonb) @> jsonb_build_array(name)
        )
      )
  )
);
