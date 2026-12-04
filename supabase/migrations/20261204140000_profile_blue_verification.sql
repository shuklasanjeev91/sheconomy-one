-- LinkedIn/Amazon-style blue tick (identity/notable), separate from
-- profiles.is_verified (human/face access gate).

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blue_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blue_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS blue_verified_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL;

COMMENT ON COLUMN public.profiles.blue_verified IS
  'Identity / notable blue-tick badge. Distinct from is_verified (human/face).';
COMMENT ON COLUMN public.profiles.blue_verified_at IS
  'When blue_verified was last granted.';
COMMENT ON COLUMN public.profiles.blue_verified_by IS
  'Admin profile id that granted or last changed blue_verified.';

CREATE INDEX IF NOT EXISTS profiles_blue_verified_idx
  ON public.profiles (blue_verified)
  WHERE blue_verified = true;

-- Members must not self-grant / self-clear blue_verified*.
CREATE OR REPLACE FUNCTION public.enforce_profile_blue_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  claims_raw text := current_setting('request.jwt.claims', true);
  claims jsonb := nullif(claims_raw, '')::jsonb;
  jwt_role text := coalesce(claims ->> 'role', '');
  caller uuid := auth.uid();
BEGIN
  -- No JWT (migrations / dashboard SQL) or service_role may set the flag.
  IF claims IS NULL OR jwt_role = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF caller IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.profiles a WHERE a.id = caller AND a.role = 'A'
    ) THEN
      RETURN NEW;
    END IF;
    NEW.blue_verified := false;
    NEW.blue_verified_at := NULL;
    NEW.blue_verified_by := NULL;
    RETURN NEW;
  END IF;

  IF NEW.blue_verified IS NOT DISTINCT FROM OLD.blue_verified
     AND NEW.blue_verified_at IS NOT DISTINCT FROM OLD.blue_verified_at
     AND NEW.blue_verified_by IS NOT DISTINCT FROM OLD.blue_verified_by THEN
    RETURN NEW;
  END IF;

  IF caller IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles a WHERE a.id = caller AND a.role = 'A'
  ) THEN
    RETURN NEW;
  END IF;

  -- Non-admin / non-service: restore previous values.
  NEW.blue_verified := OLD.blue_verified;
  NEW.blue_verified_at := OLD.blue_verified_at;
  NEW.blue_verified_by := OLD.blue_verified_by;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_profile_blue_verified ON public.profiles;
CREATE TRIGGER trg_enforce_profile_blue_verified
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_blue_verified();

CREATE TABLE IF NOT EXISTS public.profile_blue_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  category text NOT NULL DEFAULT 'identity'
    CHECK (category IN ('identity', 'creator', 'business', 'notable')),
  statement text NOT NULL,
  evidence_urls text[] NOT NULL DEFAULT '{}',
  reviewer_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CONSTRAINT profile_blue_verification_statement_len
    CHECK (char_length(trim(statement)) BETWEEN 20 AND 1000)
);

CREATE UNIQUE INDEX IF NOT EXISTS profile_blue_verification_one_pending
  ON public.profile_blue_verification_requests (user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS profile_blue_verification_status_idx
  ON public.profile_blue_verification_requests (status, created_at DESC);

ALTER TABLE public.profile_blue_verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profile_blue_verification_select_own ON public.profile_blue_verification_requests;
CREATE POLICY profile_blue_verification_select_own
  ON public.profile_blue_verification_requests
  FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'A')
  );

DROP POLICY IF EXISTS profile_blue_verification_insert_own ON public.profile_blue_verification_requests;
CREATE POLICY profile_blue_verification_insert_own
  ON public.profile_blue_verification_requests
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_verified = true
        AND coalesce(p.blue_verified, false) = false
        AND coalesce(p.profile_completion_percentage, 0) >= 40
    )
  );

DROP POLICY IF EXISTS profile_blue_verification_update_own_cancel ON public.profile_blue_verification_requests;
CREATE POLICY profile_blue_verification_update_own_cancel
  ON public.profile_blue_verification_requests
  FOR UPDATE
  USING (auth.uid() = user_id AND status = 'pending')
  WITH CHECK (auth.uid() = user_id AND status = 'cancelled');

-- Admin grant / revoke blue tick
CREATE OR REPLACE FUNCTION public.admin_set_profile_blue_verified(
  p_user_id uuid,
  p_verified boolean,
  p_note text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  result public.profiles;
BEGIN
  IF caller IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles a WHERE a.id = caller AND a.role = 'A'
  ) THEN
    RAISE EXCEPTION 'Admin only';
  END IF;

  UPDATE public.profiles
  SET
    blue_verified = coalesce(p_verified, false),
    blue_verified_at = CASE WHEN coalesce(p_verified, false) THEN now() ELSE NULL END,
    blue_verified_by = CASE WHEN coalesce(p_verified, false) THEN caller ELSE NULL END,
    updated_at = now()
  WHERE id = p_user_id
  RETURNING * INTO result;

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF coalesce(p_verified, false) THEN
    UPDATE public.profile_blue_verification_requests
    SET
      status = 'approved',
      reviewer_id = caller,
      review_note = nullif(trim(coalesce(p_note, '')), ''),
      reviewed_at = now()
    WHERE user_id = p_user_id AND status = 'pending';
  END IF;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_profile_blue_verified(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_blue_verified(uuid, boolean, text) TO authenticated;

-- Admin approve / reject a request
CREATE OR REPLACE FUNCTION public.admin_review_blue_verification_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text DEFAULT NULL
)
RETURNS public.profile_blue_verification_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  req public.profile_blue_verification_requests;
BEGIN
  IF caller IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles a WHERE a.id = caller AND a.role = 'A'
  ) THEN
    RAISE EXCEPTION 'Admin only';
  END IF;

  SELECT * INTO req
  FROM public.profile_blue_verification_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF req.id IS NULL THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  IF req.status <> 'pending' THEN
    RAISE EXCEPTION 'Request is not pending';
  END IF;

  UPDATE public.profile_blue_verification_requests
  SET
    status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
    reviewer_id = caller,
    review_note = nullif(trim(coalesce(p_note, '')), ''),
    reviewed_at = now()
  WHERE id = p_request_id
  RETURNING * INTO req;

  IF p_approve THEN
    UPDATE public.profiles
    SET
      blue_verified = true,
      blue_verified_at = now(),
      blue_verified_by = caller,
      updated_at = now()
    WHERE id = req.user_id;
  END IF;

  RETURN req;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_blue_verification_request(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_blue_verification_request(uuid, boolean, text) TO authenticated;

-- Member submit helper (eligibility + single pending)
CREATE OR REPLACE FUNCTION public.submit_blue_verification_request(
  p_category text,
  p_statement text,
  p_evidence_urls text[] DEFAULT '{}'
)
RETURNS public.profile_blue_verification_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  profile public.profiles;
  req public.profile_blue_verification_requests;
  category text := coalesce(nullif(trim(p_category), ''), 'identity');
  statement text := trim(coalesce(p_statement, ''));
  urls text[] := coalesce(p_evidence_urls, '{}');
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF category NOT IN ('identity', 'creator', 'business', 'notable') THEN
    RAISE EXCEPTION 'Invalid category';
  END IF;

  IF char_length(statement) < 20 OR char_length(statement) > 1000 THEN
    RAISE EXCEPTION 'Statement must be 20–1000 characters';
  END IF;

  SELECT * INTO profile FROM public.profiles WHERE id = caller;
  IF profile.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF coalesce(profile.is_verified, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Complete human verification first';
  END IF;

  IF coalesce(profile.blue_verified, false) THEN
    RAISE EXCEPTION 'Already blue-verified';
  END IF;

  IF coalesce(profile.profile_completion_percentage, 0) < 40 THEN
    RAISE EXCEPTION 'Complete your profile before applying';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profile_blue_verification_requests
    WHERE user_id = caller AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'You already have a pending request';
  END IF;

  INSERT INTO public.profile_blue_verification_requests (
    user_id, category, statement, evidence_urls
  )
  VALUES (caller, category, statement, urls)
  RETURNING * INTO req;

  RETURN req;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_blue_verification_request(text, text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_blue_verification_request(text, text, text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_blue_verification_request(p_request_id uuid)
RETURNS public.profile_blue_verification_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid := auth.uid();
  req public.profile_blue_verification_requests;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE public.profile_blue_verification_requests
  SET status = 'cancelled', reviewed_at = now()
  WHERE id = p_request_id
    AND user_id = caller
    AND status = 'pending'
  RETURNING * INTO req;

  IF req.id IS NULL THEN
    RAISE EXCEPTION 'Pending request not found';
  END IF;

  RETURN req;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_blue_verification_request(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_blue_verification_request(uuid) TO authenticated;

-- Feed author blue tick (append column — safe for CREATE OR REPLACE VIEW)
CREATE OR REPLACE VIEW public.posts_with_stats AS
SELECT
  p.id,
  p.user_id,
  p.content,
  p.image_url,
  p.video_url,
  p.media_urls,
  p.link_preview_data,
  p.created_at,
  p.updated_at,
  p.is_pinned,
  p.is_deleted,
  p.visibility,
  p.post_type,
  p.post_data,
  p.celebration_data,
  p.original_post_id,
  p.repost_comment,
  p.repost_count,
  p.allow_comments,
  p.allow_reactions,
  p.engagement_score,
  p.published_at,
  p.event_title,
  p.event_description,
  p.event_location,
  p.event_start_time,
  p.event_end_time,
  p.event_rsvp_enabled,
  p.tags,
  p.mentions,
  p.language,
  p.content_warning,
  pr.full_name AS author_name,
  pr.avatar_url AS author_avatar,
  pr.headline AS author_headline,
  pr.is_verified AS author_verified,
  COALESCE(reaction_stats.total_reactions, 0::bigint) AS total_reactions,
  COALESCE(reaction_stats.like_count, 0::bigint) AS like_count,
  COALESCE(reaction_stats.love_count, 0::bigint) AS love_count,
  COALESCE(reaction_stats.celebrate_count, 0::bigint) AS celebrate_count,
  COALESCE(reaction_stats.support_count, 0::bigint) AS support_count,
  COALESCE(reaction_stats.insightful_count, 0::bigint) AS insightful_count,
  COALESCE(reaction_stats.funny_count, 0::bigint) AS funny_count,
  COALESCE(comment_stats.total_comments, 0::bigint) AS total_comments,
  COALESCE(view_stats.total_views, 0::bigint) AS total_views,
  COALESCE(view_stats.unique_views, 0::bigint) AS unique_views,
  p.image_urls,
  p.video_urls,
  COALESCE(pr.blue_verified, false) AS author_blue_verified
FROM posts p
LEFT JOIN profiles pr ON p.user_id = pr.id
LEFT JOIN (
  SELECT
    post_reactions.post_id,
    count(*) AS total_reactions,
    count(CASE WHEN post_reactions.reaction_type::text = 'like'::text THEN 1 ELSE NULL::integer END) AS like_count,
    count(CASE WHEN post_reactions.reaction_type::text = 'love'::text THEN 1 ELSE NULL::integer END) AS love_count,
    count(CASE WHEN post_reactions.reaction_type::text = 'celebrate'::text THEN 1 ELSE NULL::integer END) AS celebrate_count,
    count(CASE WHEN post_reactions.reaction_type::text = 'support'::text THEN 1 ELSE NULL::integer END) AS support_count,
    count(CASE WHEN post_reactions.reaction_type::text = 'insightful'::text THEN 1 ELSE NULL::integer END) AS insightful_count,
    count(CASE WHEN post_reactions.reaction_type::text = 'funny'::text THEN 1 ELSE NULL::integer END) AS funny_count
  FROM post_reactions
  GROUP BY post_reactions.post_id
) reaction_stats ON p.id = reaction_stats.post_id
LEFT JOIN (
  SELECT comments.post_id, count(*) AS total_comments
  FROM comments
  WHERE comments.is_deleted = false
  GROUP BY comments.post_id
) comment_stats ON p.id = comment_stats.post_id
LEFT JOIN (
  SELECT
    post_views.post_id,
    count(*) AS total_views,
    count(DISTINCT post_views.user_id) AS unique_views
  FROM post_views
  GROUP BY post_views.post_id
) view_stats ON p.id = view_stats.post_id;
