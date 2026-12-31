-- Allow Admin and the owning Company to reassign a case returned by its Supervisor.
-- The selected Supervisor may be the same Supervisor or any other valid Supervisor.
CREATE OR REPLACE FUNCTION public.prevent_non_admin_case_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.status = 'Completed' THEN
    RAISE EXCEPTION 'Completed cases are locked and cannot be edited.'
      USING ERRCODE = '42501';
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Reassignment after Supervisor return: no restriction on which Supervisor is selected.
  IF public.current_role() = 'admin'
     AND OLD.status = 'Returned to Admin/Company'
     AND NEW.status = 'Pending'
     AND OLD.supervisor_id IS NULL
     AND NEW.supervisor_id IS NOT NULL
     AND NEW.verifier_id IS NULL
     AND (to_jsonb(NEW) - 'supervisor_id' - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND OLD.status = 'Returned to Admin/Company'
     AND NEW.status = 'Pending'
     AND OLD.supervisor_id IS NULL
     AND NEW.supervisor_id IS NOT NULL
     AND NEW.verifier_id IS NULL
     AND (to_jsonb(NEW) - 'supervisor_id' - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'admin'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND (to_jsonb(NEW) - 'verifier_id' - 'updated_at')
         = (to_jsonb(OLD) - 'verifier_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id IS NULL
     AND NEW.verifier_id IS NULL
     AND NEW.status = 'Returned to Admin/Company'
     AND current_setting('pal_verify.supervisor_return', true) = 'on'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'verifier_id' - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'verifier_id' - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'verifier'
     AND NEW.verifier_id IS NOT DISTINCT FROM OLD.verifier_id
     AND OLD.status = 'Pending'
     AND NEW.status = 'In Progress'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1 FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id AND a.verifier_id = auth.uid()
         AND a.status IN ('Assigned', 'In Progress')
     ) THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed'
     AND OLD.status IS DISTINCT FROM 'Completed'
     AND current_setting('pal_verify.supervisor_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'verifier'
     AND NEW.verifier_id IS NOT DISTINCT FROM OLD.verifier_id
     AND NEW.status = 'In Progress'
     AND OLD.status IN ('Pending', 'In Progress')
     AND current_setting('pal_verify.verifier_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1 FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id AND a.verifier_id = auth.uid() AND a.status = 'Submitted'
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.case_verification_assignments a
       WHERE a.case_id = OLD.id AND a.status <> 'Submitted'
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized status changes are allowed.'
    USING ERRCODE = '42501';
END;
$function$;
