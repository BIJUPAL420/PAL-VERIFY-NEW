-- Allow the controlled Supervisor return RPC to clear assignment IDs and change the case status.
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

  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  IF public.current_role() = 'admin'
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at') = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'company'
     AND OLD.created_by = auth.uid()
     AND NEW.created_by = OLD.created_by
     AND (to_jsonb(NEW) - 'supervisor_id' - 'updated_at') = (to_jsonb(OLD) - 'supervisor_id' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND (to_jsonb(NEW) - 'verifier_id' - 'updated_at') = (to_jsonb(OLD) - 'verifier_id' - 'updated_at') THEN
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
     AND OLD.status = 'Pending' AND NEW.status = 'In Progress'
     AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (SELECT 1 FROM public.case_verification_assignments a WHERE a.case_id = OLD.id AND a.verifier_id = auth.uid() AND a.status IN ('Assigned', 'In Progress')) THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'supervisor'
     AND OLD.supervisor_id = auth.uid()
     AND NEW.supervisor_id = OLD.supervisor_id
     AND NEW.status = 'Completed' AND OLD.status IS DISTINCT FROM 'Completed'
     AND current_setting('pal_verify.supervisor_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at') THEN
    RETURN NEW;
  END IF;

  IF public.current_role() = 'verifier'
     AND NEW.verifier_id IS NOT DISTINCT FROM OLD.verifier_id
     AND NEW.status = 'In Progress' AND OLD.status IN ('Pending', 'In Progress')
     AND current_setting('pal_verify.verifier_completion', true) = 'on'
     AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at')
     AND EXISTS (SELECT 1 FROM public.case_verification_assignments a WHERE a.case_id = OLD.id AND a.verifier_id = auth.uid() AND a.status = 'Submitted')
     AND NOT EXISTS (SELECT 1 FROM public.case_verification_assignments a WHERE a.case_id = OLD.id AND a.status <> 'Submitted') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Case details are locked. Only assignment or authorized status changes are allowed.'
    USING ERRCODE = '42501';
END;
$function$;

CREATE OR REPLACE FUNCTION public.supervisor_return_case_to_admin_company(p_case_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_case public.cases%rowtype;
  v_role text;
  v_count integer := 0;
  v_verifier_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT lower(coalesce(p.role,'')) INTO v_role FROM public.profiles p WHERE p.id = auth.uid();
  IF v_role <> 'supervisor' THEN RAISE EXCEPTION 'Only the assigned Supervisor can return this case'; END IF;
  IF length(trim(coalesce(p_reason,''))) = 0 THEN RAISE EXCEPTION 'A return reason is required'; END IF;

  SELECT * INTO v_case FROM public.cases c WHERE c.id = p_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found'; END IF;
  IF v_case.supervisor_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You can only return a case assigned to you'; END IF;
  IF lower(coalesce(v_case.status,'')) = 'completed' THEN RAISE EXCEPTION 'A fully completed case cannot be returned'; END IF;

  SELECT coalesce(v_case.verifier_id, (SELECT a.verifier_id FROM public.case_verification_assignments a WHERE a.case_id = p_case_id ORDER BY a.created_at DESC LIMIT 1)) INTO v_verifier_id;
  INSERT INTO public.case_returns (case_id, verifier_id, supervisor_id, reason, returned_by, target_role)
  VALUES (p_case_id, v_verifier_id, auth.uid(), trim(p_reason), auth.uid(), 'admin_company');

  UPDATE public.case_verification_assignments SET status = 'Returned' WHERE case_id = p_case_id AND status <> 'Submitted';
  GET DIAGNOSTICS v_count = ROW_COUNT;

  PERFORM set_config('pal_verify.supervisor_return', 'on', true);
  UPDATE public.cases SET supervisor_id = NULL, verifier_id = NULL, status = 'Returned to Admin/Company' WHERE id = p_case_id;

  RETURN jsonb_build_object('success', true, 'returned_assignments', v_count, 'status', 'Returned to Admin/Company');
END;
$function$;
