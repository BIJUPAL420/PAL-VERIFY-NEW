-- PAL VERIFY: lock case details after creation; preserve assignment workflow.
-- Run in the active Supabase project: yqqgaoacoactdsdkaaql.

-- Remove legacy case-edit triggers that would conflict with the single rule below.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT tgname
    FROM pg_trigger
    WHERE tgrelid = 'public.cases'::regclass
      AND NOT tgisinternal
      AND tgfoid IN (
        to_regprocedure('public.prevent_non_admin_case_edit()'),
        to_regprocedure('public.restrict_non_admin_case_edits()')
      )
  LOOP
    EXECUTE format('DROP TRIGGER %I ON public.cases', t.tgname);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_non_admin_case_edit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Once completed, nobody may update any field, including Admin.
  IF OLD.status = 'Completed' THEN
    RAISE EXCEPTION 'Completed cases are locked and cannot be edited.'
      USING ERRCODE = '42501';
  END IF;

  -- Calls made without an authenticated user (trusted server/database work).
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admin may ONLY change the Supervisor assignment.
  IF public.current_role() = 'admin'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Company may ONLY assign/change Supervisor on cases created by that Company.
  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at')
         = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Assigned Supervisor may ONLY assign/change Verifier.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND (to_jsonb(NEW) - 'verifier_id' - 'updated_at')
         = (to_jsonb(OLD) - 'verifier_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  -- Assigned Supervisor may mark a case Completed only after reviewing its report.
  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed'
     AND OLD.status IS DISTINCT FROM 'Completed'
     AND (to_jsonb(NEW) - 'status' - 'updated_at')
         = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (
       SELECT 1
       FROM public.field_reports fr
       WHERE fr.case_id = OLD.id
         AND fr.reviewed_by = auth.uid()
         AND fr.reviewed_at IS NOT NULL
     ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment is allowed.'
    USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS cases_lock_case_details ON public.cases;
CREATE TRIGGER cases_lock_case_details
BEFORE UPDATE ON public.cases
FOR EACH ROW
EXECUTE FUNCTION public.prevent_non_admin_case_edit();

-- Replace all UPDATE policies: Admin, owning Company, and assigned Supervisor
-- can reach the trigger, which then restricts the exact permitted column change.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'cases'
      AND cmd = 'UPDATE'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.cases', p.policyname);
  END LOOP;
END;
$$;

CREATE POLICY "cases update assignment only"
ON public.cases
FOR UPDATE TO authenticated
USING (
  public.current_role() = 'admin'
  OR (public.current_role() = 'company' AND created_by = auth.uid())
  OR (public.current_role() = 'supervisor' AND supervisor_id = auth.uid())
)
WITH CHECK (
  public.current_role() = 'admin'
  OR (public.current_role() = 'company' AND created_by = auth.uid())
  OR (public.current_role() = 'supervisor' AND supervisor_id = auth.uid())
);

-- Remove every existing DELETE policy so Company cannot retain delete access.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'cases'
      AND cmd = 'DELETE'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.cases', p.policyname);
  END LOOP;
END;
$$;

CREATE POLICY "cases delete admin only"
ON public.cases
FOR DELETE TO authenticated
USING (public.current_role() = 'admin');
