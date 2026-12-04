-- Staff admins use profiles.role = 'A' (not legacy 'admin').
CREATE OR REPLACE FUNCTION public.rewards_is_staff_admin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_user_id
      AND p.role IN ('A', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public.rewards_is_staff_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rewards_is_staff_admin(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_reward_points_adjust(
  p_user_id uuid,
  p_points integer,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_points integer := coalesce(p_points, 0);
  v_result jsonb;
  v_key text;
BEGIN
  IF v_admin IS NULL OR NOT public.rewards_is_staff_admin(v_admin) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_user_id IS NULL OR v_points = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  v_key := 'admin:adjust:' || p_user_id::text || ':' || v_admin::text || ':' ||
    floor(extract(epoch from clock_timestamp()) * 1000)::text;

  IF v_points > 0 THEN
    v_result := public.reward_points_credit(
      p_user_id, v_points, 'adjustment', v_key,
      coalesce(nullif(trim(p_reason), ''), 'Admin adjustment'),
      jsonb_build_object('admin_id', v_admin, 'reason', p_reason)
    );
  ELSE
    v_result := public.reward_points_debit(
      p_user_id, abs(v_points), 'adjustment', v_key,
      coalesce(nullif(trim(p_reason), ''), 'Admin adjustment'),
      jsonb_build_object('admin_id', v_admin, 'reason', p_reason)
    );
  END IF;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_rewards_kpi_snapshot(
  p_days integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_since timestamptz;
  v_cashback numeric;
  v_clawback numeric;
  v_redeemed numeric;
  v_referral numeric;
  v_points_earned bigint;
  v_points_redeemed bigint;
  v_invite_attaches bigint;
BEGIN
  IF v_admin IS NULL OR NOT public.rewards_is_staff_admin(v_admin) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  v_since := now() - make_interval(days => greatest(coalesce(p_days, 30), 1));

  SELECT coalesce(sum(amount), 0) INTO v_cashback
  FROM public.platform_wallet_ledger
  WHERE entry_type = 'cashback_credit' AND created_at >= v_since;

  SELECT coalesce(sum(amount), 0) INTO v_clawback
  FROM public.platform_wallet_ledger
  WHERE entry_type = 'cashback_clawback' AND created_at >= v_since;

  SELECT coalesce(sum(amount), 0) INTO v_redeemed
  FROM public.platform_wallet_ledger
  WHERE entry_type = 'points_redeem' AND created_at >= v_since;

  SELECT coalesce(sum(amount), 0) INTO v_referral
  FROM public.platform_wallet_ledger
  WHERE entry_type = 'referral_credit' AND created_at >= v_since;

  SELECT coalesce(sum(points), 0) INTO v_points_earned
  FROM public.reward_point_ledger
  WHERE direction = 'credit' AND created_at >= v_since;

  SELECT coalesce(sum(points), 0) INTO v_points_redeemed
  FROM public.reward_point_ledger
  WHERE entry_type = 'redeem' AND created_at >= v_since;

  SELECT count(*) INTO v_invite_attaches
  FROM public.profiles
  WHERE referred_by IS NOT NULL AND created_at >= v_since;

  RETURN jsonb_build_object(
    'ok', true,
    'days', greatest(coalesce(p_days, 30), 1),
    'cashback_out', v_cashback,
    'cashback_clawback', v_clawback,
    'points_redeem_inr', v_redeemed,
    'referral_out', v_referral,
    'rewards_cash_out_net', greatest(v_cashback + v_redeemed + v_referral - v_clawback, 0),
    'shepoints_earned', v_points_earned,
    'shepoints_redeemed', v_points_redeemed,
    'invite_attaches', v_invite_attaches
  );
END;
$$;
