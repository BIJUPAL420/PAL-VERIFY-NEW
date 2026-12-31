-- Allow the controlled Supervisor return workflow to set its dedicated status.
ALTER TABLE public.cases DROP CONSTRAINT IF EXISTS cases_status_check;
ALTER TABLE public.cases
  ADD CONSTRAINT cases_status_check
  CHECK (status = ANY (ARRAY[
    'Pending'::text,
    'In Progress'::text,
    'Examin Complete'::text,
    'Completed'::text,
    'Rejected'::text,
    'Returned to Admin/Company'::text
  ]));
