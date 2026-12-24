-- PAL VERIFY: safe migration for the updated Add Case form.
-- Run once in Supabase SQL Editor.

alter table public.cases add column if not exists verification_types text[] not null default '{}';
alter table public.cases add column if not exists triage text;
alter table public.cases add column if not exists case_photo_paths text[] not null default '{}';

-- Preserve compatibility with old records and the existing field-report workflow.
update public.cases
set verification_types = array[type]
where coalesce(cardinality(verification_types), 0) = 0
  and type is not null;

insert into storage.buckets (id, name, public)
values ('case-photos', 'case-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "Admin and company upload case photos" on storage.objects;
create policy "Admin and company upload case photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'case-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.current_role() in ('admin','company')
);

drop policy if exists "Authorized team read case photos" on storage.objects;
create policy "Authorized team read case photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'case-photos'
  and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[2]
      and (
        public.current_role() = 'admin'
        or (public.current_role() = 'company' and c.created_by = auth.uid() and (storage.foldername(name))[1] = auth.uid()::text)
        or (public.current_role() = 'supervisor' and c.supervisor_id = auth.uid())
      )
  )
);
