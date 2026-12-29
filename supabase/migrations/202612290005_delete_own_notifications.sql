-- Let each signed-in user permanently clear only their own notifications.
DROP POLICY IF EXISTS "users delete own notifications" ON public.user_notifications;
CREATE POLICY "users delete own notifications"
ON public.user_notifications
FOR DELETE
TO authenticated
USING (user_id = auth.uid());
