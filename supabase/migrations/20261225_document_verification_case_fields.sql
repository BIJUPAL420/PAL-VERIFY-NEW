-- Add document verification details to cases.
alter table public.cases
  add column if not exists document_name text,
  add column if not exists document_trigger text;
