-- Shop team access (Etsy/Amazon-style):
--   shops.user_id              → founder / legal owner (immutable transfer not in v1)
--   shop_members               → founder + managers + staff who can run the shop
--   profiles                   → person / founder profile (separate from shop)
--
-- Roles:
--   owner   → founder (auto for shops.user_id); full control including team
--   manager → can manage shop profile, listings, orders, invite staff
--   staff   → can manage listings/orders; cannot edit shop profile / team / KYC

CREATE TABLE IF NOT EXISTS public.shop_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops (id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users (id) ON DELETE CASCADE,
  invite_email text,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'staff')),
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited', 'active', 'revoked')),
  invited_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  invited_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shop_members_identity_chk CHECK (
    user_id IS NOT NULL OR nullif(trim(invite_email), '') IS NOT NULL
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS shop_members_shop_user_uidx
  ON public.shop_members (shop_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS shop_members_shop_email_uidx
  ON public.shop_members (shop_id, lower(invite_email))
  WHERE invite_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS shop_members_user_active_idx
  ON public.shop_members (user_id, status)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS shop_members_email_invited_idx
  ON public.shop_members (lower(invite_email), status)
  WHERE invite_email IS NOT NULL;

COMMENT ON TABLE public.shop_members IS
  'Shop team: founder (owner) plus managers/staff who can operate the storefront.';

ALTER TABLE public.shop_members ENABLE ROW LEVEL SECURITY;

-- ── Helpers ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.is_shop_founder(p_shop_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.shops s
    WHERE s.id = p_shop_id AND s.user_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.user_shop_role(p_shop_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN public.is_shop_founder(p_shop_id, p_user_id) THEN 'owner'
    ELSE (
      SELECT m.role
      FROM public.shop_members m
      WHERE m.shop_id = p_shop_id
        AND m.user_id = p_user_id
        AND m.status = 'active'
      ORDER BY CASE m.role WHEN 'owner' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END
      LIMIT 1
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.user_can_manage_shop(p_shop_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(public.user_shop_role(p_shop_id, p_user_id), '') IN ('owner', 'manager', 'staff');
$$;

CREATE OR REPLACE FUNCTION public.user_can_manage_shop_team(p_shop_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(public.user_shop_role(p_shop_id, p_user_id), '') IN ('owner', 'manager');
$$;

CREATE OR REPLACE FUNCTION public.user_can_edit_shop_profile(p_shop_id uuid, p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(public.user_shop_role(p_shop_id, p_user_id), '') IN ('owner', 'manager');
$$;

REVOKE ALL ON FUNCTION public.is_shop_founder(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_shop_role(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_can_manage_shop(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_can_manage_shop_team(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_can_edit_shop_profile(uuid, uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_shop_founder(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_shop_role(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_can_manage_shop(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_can_manage_shop_team(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_can_edit_shop_profile(uuid, uuid) TO authenticated;

-- ── Seed founders as active owners ───────────────────────────────────────────

INSERT INTO public.shop_members (shop_id, user_id, role, status, invited_by, invited_at, accepted_at)
SELECT s.id, s.user_id, 'owner', 'active', s.user_id, s.created_at, s.created_at
FROM public.shops s
WHERE s.user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.shop_members m
    WHERE m.shop_id = s.id
      AND m.user_id = s.user_id
  );

-- Migrate legacy JSON team_members emails → invited rows (best effort).
INSERT INTO public.shop_members (shop_id, invite_email, role, status, invited_by, invited_at)
SELECT
  s.id,
  lower(trim(elem->>'email')),
  CASE
    WHEN elem->>'role' IN ('manager', 'staff') THEN elem->>'role'
    ELSE 'staff'
  END,
  'invited',
  s.user_id,
  COALESCE((elem->>'invited_at')::timestamptz, now())
FROM public.shops s
CROSS JOIN LATERAL jsonb_array_elements(
  CASE
    WHEN jsonb_typeof(s.shop_metadata->'team_members') = 'array'
      THEN s.shop_metadata->'team_members'
    ELSE '[]'::jsonb
  END
) AS elem
WHERE nullif(trim(elem->>'email'), '') IS NOT NULL
  AND lower(trim(elem->>'email')) NOT IN (
    SELECT lower(p.email)
    FROM public.profiles p
    WHERE p.id = s.user_id AND p.email IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.shop_members m
    WHERE m.shop_id = s.id
      AND m.invite_email IS NOT NULL
      AND lower(m.invite_email) = lower(trim(elem->>'email'))
  );

-- Link invited rows to existing profiles by email.
UPDATE public.shop_members m
SET
  user_id = p.id,
  updated_at = now()
FROM public.profiles p
WHERE m.user_id IS NULL
  AND m.invite_email IS NOT NULL
  AND p.email IS NOT NULL
  AND lower(p.email) = lower(m.invite_email)
  AND m.status = 'invited';

-- ── Keep founder membership in sync on shop insert ───────────────────────────

CREATE OR REPLACE FUNCTION public.ensure_shop_founder_membership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.shop_members m
    WHERE m.shop_id = NEW.id AND m.user_id = NEW.user_id
  ) THEN
    INSERT INTO public.shop_members (shop_id, user_id, role, status, invited_by, invited_at, accepted_at)
    VALUES (NEW.id, NEW.user_id, 'owner', 'active', NEW.user_id, now(), now());
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_shop_founder_membership ON public.shops;
CREATE TRIGGER trg_ensure_shop_founder_membership
  AFTER INSERT ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_shop_founder_membership();

-- ── RPCs ─────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.shop_invite_member(
  p_shop_id uuid,
  p_email text,
  p_role text DEFAULT 'staff'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email text;
  v_uid uuid;
  v_existing uuid;
  v_id uuid;
  v_caller_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  v_caller_role := public.user_shop_role(p_shop_id, auth.uid());
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'manager') THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  IF p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'invalid_role';
  END IF;

  -- Managers may only invite staff.
  IF v_caller_role = 'manager' AND p_role <> 'staff' THEN
    RAISE EXCEPTION 'managers_invite_staff_only';
  END IF;

  v_email := lower(trim(COALESCE(p_email, '')));
  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'invalid_email';
  END IF;

  SELECT id INTO v_uid
  FROM public.profiles
  WHERE lower(email) = v_email
  LIMIT 1;

  IF v_uid IS NOT NULL AND public.is_shop_founder(p_shop_id, v_uid) THEN
    RAISE EXCEPTION 'cannot_invite_founder';
  END IF;

  SELECT id INTO v_existing
  FROM public.shop_members
  WHERE shop_id = p_shop_id
    AND (
      (v_uid IS NOT NULL AND user_id = v_uid)
      OR (invite_email IS NOT NULL AND lower(invite_email) = v_email)
    )
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    UPDATE public.shop_members
    SET
      role = p_role,
      status = CASE
        WHEN user_id IS NOT NULL AND status = 'active' THEN 'active'
        ELSE 'invited'
      END,
      invite_email = COALESCE(invite_email, v_email),
      user_id = COALESCE(user_id, v_uid),
      invited_by = auth.uid(),
      invited_at = now(),
      updated_at = now()
    WHERE id = v_existing
    RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  INSERT INTO public.shop_members (
    shop_id, user_id, invite_email, role, status, invited_by, invited_at
  )
  VALUES (
    p_shop_id,
    v_uid,
    v_email,
    p_role,
    CASE WHEN v_uid IS NOT NULL THEN 'invited' ELSE 'invited' END,
    auth.uid(),
    now()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shop_accept_invite(p_member_id uuid DEFAULT NULL, p_shop_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row public.shop_members%ROWTYPE;
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT lower(email) INTO v_email FROM public.profiles WHERE id = auth.uid();

  SELECT * INTO v_row
  FROM public.shop_members
  WHERE status = 'invited'
    AND role IN ('manager', 'staff')
    AND (
      (p_member_id IS NOT NULL AND id = p_member_id)
      OR (
        p_member_id IS NULL
        AND (
          user_id = auth.uid()
          OR (v_email IS NOT NULL AND lower(invite_email) = v_email)
        )
        AND (p_shop_id IS NULL OR shop_id = p_shop_id)
      )
    )
  ORDER BY invited_at DESC
  LIMIT 1;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'invite_not_found';
  END IF;

  UPDATE public.shop_members
  SET
    user_id = auth.uid(),
    status = 'active',
    accepted_at = now(),
    updated_at = now()
  WHERE id = v_row.id
  RETURNING id INTO v_row.id;

  -- Team members need vendor console access.
  UPDATE public.profiles
  SET
    role = CASE WHEN COALESCE(role, 'U') IN ('A', 'V') THEN role ELSE 'V' END,
    updated_at = now()
  WHERE id = auth.uid();

  RETURN v_row.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shop_update_member_role(
  p_member_id uuid,
  p_role text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row public.shop_members%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'invalid_role';
  END IF;

  SELECT * INTO v_row FROM public.shop_members WHERE id = p_member_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'member_not_found';
  END IF;

  IF v_row.role = 'owner' OR public.is_shop_founder(v_row.shop_id, v_row.user_id) THEN
    RAISE EXCEPTION 'cannot_change_founder';
  END IF;

  IF public.user_shop_role(v_row.shop_id, auth.uid()) <> 'owner' THEN
    RAISE EXCEPTION 'owner_only';
  END IF;

  UPDATE public.shop_members
  SET role = p_role, updated_at = now()
  WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shop_remove_member(p_member_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_row public.shop_members%ROWTYPE;
  v_caller_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_row FROM public.shop_members WHERE id = p_member_id;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'member_not_found';
  END IF;

  IF v_row.role = 'owner' OR public.is_shop_founder(v_row.shop_id, v_row.user_id) THEN
    RAISE EXCEPTION 'cannot_remove_founder';
  END IF;

  v_caller_role := public.user_shop_role(v_row.shop_id, auth.uid());
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'manager') THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  IF v_caller_role = 'manager' AND v_row.role <> 'staff' THEN
    RAISE EXCEPTION 'managers_remove_staff_only';
  END IF;

  UPDATE public.shop_members
  SET status = 'revoked', updated_at = now()
  WHERE id = p_member_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shop_list_members(p_shop_id uuid)
RETURNS TABLE (
  id uuid,
  shop_id uuid,
  user_id uuid,
  invite_email text,
  role text,
  status text,
  invited_at timestamptz,
  accepted_at timestamptz,
  full_name text,
  username text,
  avatar_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF NOT public.user_can_manage_shop(p_shop_id, auth.uid())
     AND NOT public.is_shop_founder(p_shop_id, auth.uid()) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    m.shop_id,
    m.user_id,
    m.invite_email,
    m.role,
    m.status,
    m.invited_at,
    m.accepted_at,
    p.full_name,
    p.username,
    p.avatar_url
  FROM public.shop_members m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  WHERE m.shop_id = p_shop_id
    AND m.status IN ('invited', 'active')
  ORDER BY
    CASE m.role WHEN 'owner' THEN 1 WHEN 'manager' THEN 2 ELSE 3 END,
    m.invited_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_my_shop_invites()
RETURNS TABLE (
  id uuid,
  shop_id uuid,
  shop_name text,
  role text,
  status text,
  invited_at timestamptz,
  invite_email text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT lower(email) INTO v_email FROM public.profiles WHERE id = auth.uid();

  RETURN QUERY
  SELECT
    m.id,
    m.shop_id,
    s.shop_name::text,
    m.role,
    m.status,
    m.invited_at,
    m.invite_email
  FROM public.shop_members m
  JOIN public.shops s ON s.id = m.shop_id
  WHERE m.status = 'invited'
    AND m.role IN ('manager', 'staff')
    AND (
      m.user_id = auth.uid()
      OR (v_email IS NOT NULL AND lower(m.invite_email) = v_email)
    )
  ORDER BY m.invited_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.shop_invite_member(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shop_accept_invite(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shop_update_member_role(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shop_remove_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shop_list_members(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_my_shop_invites() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.shop_invite_member(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shop_accept_invite(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shop_update_member_role(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shop_remove_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shop_list_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_shop_invites() TO authenticated;

-- ── RLS for shop_members ─────────────────────────────────────────────────────

DROP POLICY IF EXISTS shop_members_select ON public.shop_members;
CREATE POLICY shop_members_select
  ON public.shop_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.user_can_manage_shop_team(shop_id, auth.uid())
    OR public.is_shop_founder(shop_id, auth.uid())
    OR (
      status = 'invited'
      AND invite_email IS NOT NULL
      AND lower(invite_email) = lower((SELECT email FROM public.profiles WHERE id = auth.uid()))
    )
  );

-- Mutations go through SECURITY DEFINER RPCs only.
DROP POLICY IF EXISTS shop_members_no_direct_write ON public.shop_members;
CREATE POLICY shop_members_no_direct_write
  ON public.shop_members
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- ── Expand shops RLS so active team can read/update ──────────────────────────

DROP POLICY IF EXISTS "Users can update own shops" ON public.shops;
CREATE POLICY "Users can update own shops"
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (public.user_can_edit_shop_profile(id, auth.uid()))
  WITH CHECK (public.user_can_edit_shop_profile(id, auth.uid()));

DROP POLICY IF EXISTS owners_read_own_shops ON public.shops;
CREATE POLICY owners_read_own_shops
  ON public.shops
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.user_can_manage_shop(id, auth.uid())
  );

DROP POLICY IF EXISTS owners_manage_own_shops ON public.shops;
CREATE POLICY owners_manage_own_shops
  ON public.shops
  FOR ALL
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.user_can_edit_shop_profile(id, auth.uid())
  )
  WITH CHECK (
    user_id = auth.uid()
    OR public.user_can_edit_shop_profile(id, auth.uid())
  );

-- Delete remains founder-only.
DROP POLICY IF EXISTS "Users can delete own shops" ON public.shops;
CREATE POLICY "Users can delete own shops"
  ON public.shops
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
