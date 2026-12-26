-- Security alerts used `/security`, which is not an app route. Point new and
-- existing rows at the real Security settings screen.

UPDATE public.notification_templates
SET action_url_template = '/settings/security'
WHERE template_key = 'security_alert'
  AND action_url_template = '/security';

UPDATE public.notifications
SET action_url = '/settings/security'
WHERE action_url = '/security';
