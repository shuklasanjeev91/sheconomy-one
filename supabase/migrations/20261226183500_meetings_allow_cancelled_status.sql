-- Hosts delete a Co-Work meeting by setting status to cancelled.
-- The live check only allowed scheduled, active, ended, and instant, so
-- cancel_meeting_secure failed with meetings_status_check and the card stayed.

ALTER TABLE public.meetings
  DROP CONSTRAINT IF EXISTS meetings_status_check;

ALTER TABLE public.meetings
  ADD CONSTRAINT meetings_status_check
  CHECK (status = ANY (ARRAY[
    'scheduled'::text,
    'active'::text,
    'ended'::text,
    'instant'::text,
    'cancelled'::text
  ]));
