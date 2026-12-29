-- Persistent notifications for both Field Report events:
-- 1) Verifier submits a report.
-- 2) Supervisor completes the review.
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  case_id uuid REFERENCES public.cases(id) ON DELETE CASCADE,
  report_id text,
  kind text NOT NULL,
  title text NOT NULL,
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE INDEX IF NOT EXISTS user_notifications_user_created_idx
  ON public.user_notifications(user_id, created_at DESC);

ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own notifications" ON public.user_notifications;
CREATE POLICY "Users read own notifications"
  ON public.user_notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own notifications" ON public.user_notifications;
CREATE POLICY "Users update own notifications"
  ON public.user_notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.notify_field_report_events()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  case_org text;
  case_label text;
  event_kind text;
  event_title text;
  event_message text;
  target record;
BEGIN
  SELECT NULLIF(btrim(coalesce(c.organization_name, '')), ''),
         coalesce(c.case_number, c.id::text)
    INTO case_org, case_label
    FROM public.cases c
   WHERE c.id = NEW.case_id;

  IF TG_OP = 'INSERT' THEN
    event_kind := 'field_report_submitted';
    event_title := 'New Field Report Submitted';
    event_message := 'Verifier has submitted the field report for case ' || coalesce(case_label, 'case') || '.';
  ELSIF TG_OP = 'UPDATE'
        AND OLD.reviewed_at IS NULL
        AND NEW.reviewed_at IS NOT NULL THEN
    event_kind := 'field_report_reviewed';
    event_title := 'Supervisor Review Completed';
    event_message := 'Supervisor has completed the review for case ' || coalesce(case_label, 'case') || '.';
  ELSE
    RETURN NEW;
  END IF;

  FOR target IN
    SELECT p.id
      FROM public.profiles p
     WHERE lower(coalesce(p.role, '')) = 'admin'
        OR (
          lower(coalesce(p.role, '')) = 'company'
          AND case_org IS NOT NULL
          AND lower(btrim(coalesce(p.company_name, ''))) = lower(case_org)
        )
  LOOP
    INSERT INTO public.user_notifications
      (user_id, case_id, report_id, kind, title, message)
    VALUES
      (target.id, NEW.case_id, coalesce(to_jsonb(NEW)->>'id', to_jsonb(NEW)->>'report_id'),
       event_kind, event_title, event_message);
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS field_report_notification_insert ON public.field_reports;
CREATE TRIGGER field_report_notification_insert
AFTER INSERT ON public.field_reports
FOR EACH ROW EXECUTE FUNCTION public.notify_field_report_events();

DROP TRIGGER IF EXISTS field_report_notification_review ON public.field_reports;
CREATE TRIGGER field_report_notification_review
AFTER UPDATE OF reviewed_at ON public.field_reports
FOR EACH ROW EXECUTE FUNCTION public.notify_field_report_events();

GRANT SELECT, UPDATE ON public.user_notifications TO authenticated;
