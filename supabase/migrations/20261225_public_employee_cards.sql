-- Secure public I-card verification and private employee photos.
alter table public.profiles
  add column if not exists public_card_token text,
  add column if not exists employee_photo_path text;

update public.profiles
set public_card_token = encode(gen_random_bytes(24), 'hex')
where public_card_token is null or btrim(public_card_token) = '';

create unique index if not exists profiles_public_card_token_unique
  on public.profiles(public_card_token);

insert into storage.buckets (id, name, public)
values ('employee-photos', 'employee-photos', false)
on conflict (id) do update set public = false;

drop policy if exists "Admin upload employee photos" on storage.objects;
create policy "Admin upload employee photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'employee-photos'
  and public.current_role() = 'admin'
);

drop policy if exists "Admin update employee photos" on storage.objects;
create policy "Admin update employee photos"
on storage.objects for update to authenticated
using (bucket_id = 'employee-photos' and public.current_role() = 'admin')
with check (bucket_id = 'employee-photos' and public.current_role() = 'admin');

drop policy if exists "Admin read employee photos" on storage.objects;
create policy "Admin read employee photos"
on storage.objects for select to authenticated
using (bucket_id = 'employee-photos' and public.current_role() = 'admin');

drop policy if exists "Employee team read employee photos" on storage.objects;
create policy "Employee team read employee photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'employee-photos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.current_role() = 'admin'
    or exists (
      select 1 from public.profiles p
      where p.id::text = (storage.foldername(name))[1]
        and (
          p.company_name = (select me.company_name from public.profiles me where me.id = auth.uid())
          or p.id = auth.uid()
        )
    )
  )
);
