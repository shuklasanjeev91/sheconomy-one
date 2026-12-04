-- SHEconomy Rewards: ShePoints ledger + cashback into platform_wallets.
-- Funded by monetization (ads + SHEPay), never seller commission.

-- ---------------------------------------------------------------------------
-- Wallet ledger types for cashback / redeem
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  ALTER TYPE public.platform_wallet_ledger_type ADD VALUE IF NOT EXISTS 'cashback_credit';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE public.platform_wallet_ledger_type ADD VALUE IF NOT EXISTS 'cashback_clawback';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE public.platform_wallet_ledger_type ADD VALUE IF NOT EXISTS 'points_redeem';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- ShePoints balances + ledger
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.reward_point_ledger_type AS ENUM (
    'order_earn',
    'cowork_attend',
    'cowork_host',
    'class_complete',
    'community_post',
    'connection_accept',
    'seller_verified',
    'redeem',
    'clawback',
    'adjustment'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.reward_point_balances (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  lifetime_earned integer NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
  lifetime_redeemed integer NOT NULL DEFAULT 0 CHECK (lifetime_redeemed >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reward_point_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entry_type public.reward_point_ledger_type NOT NULL,
  points integer NOT NULL CHECK (points > 0),
  direction text NOT NULL CHECK (direction IN ('credit', 'debit')),
  balance_after integer,
  idempotency_key text NOT NULL,
  order_id uuid REFERENCES public.orders (id) ON DELETE SET NULL,
  meeting_id uuid,
  program_id uuid,
  shop_id uuid REFERENCES public.shops (id) ON DELETE SET NULL,
  description text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (idempotency_key)
);

CREATE INDEX IF NOT EXISTS reward_point_ledger_user_idx
  ON public.reward_point_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.class_program_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  program_id uuid NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (user_id, program_id)
);

CREATE INDEX IF NOT EXISTS class_program_completions_user_idx
  ON public.class_program_completions (user_id, completed_at DESC);

ALTER TABLE public.reward_point_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_point_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_program_completions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reward_point_balances_select_own ON public.reward_point_balances;
CREATE POLICY reward_point_balances_select_own ON public.reward_point_balances
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS reward_point_ledger_select_own ON public.reward_point_ledger;
CREATE POLICY reward_point_ledger_select_own ON public.reward_point_ledger
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS class_program_completions_select_own ON public.class_program_completions;
CREATE POLICY class_program_completions_select_own ON public.class_program_completions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Core ShePoints credit / debit
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reward_points_get_or_create(p_user_id uuid)
RETURNS public.reward_point_balances
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.reward_point_balances%ROWTYPE;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id required';
  END IF;

  INSERT INTO public.reward_point_balances (user_id)
  VALUES (p_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_row FROM public.reward_point_balances WHERE user_id = p_user_id;
  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.reward_points_get_or_create(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reward_points_get_or_create(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reward_points_credit(
  p_user_id uuid,
  p_points integer,
  p_entry_type public.reward_point_ledger_type,
  p_idempotency_key text,
  p_description text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_order_id uuid DEFAULT NULL,
  p_meeting_id uuid DEFAULT NULL,
  p_program_id uuid DEFAULT NULL,
  p_shop_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_points integer := greatest(coalesce(p_points, 0), 0);
  v_key text := nullif(trim(p_idempotency_key), '');
  v_bal public.reward_point_balances%ROWTYPE;
  v_existing uuid;
  v_ledger_id uuid;
BEGIN
  IF v_points <= 0 OR v_key IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  PERFORM public.reward_points_get_or_create(p_user_id);

  SELECT * INTO v_bal
  FROM public.reward_point_balances
  WHERE user_id = p_user_id
  FOR UPDATE;

  SELECT id INTO v_existing
  FROM public.reward_point_ledger
  WHERE idempotency_key = v_key;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'ledger_id', v_existing,
      'balance', v_bal.balance
    );
  END IF;

  UPDATE public.reward_point_balances
  SET
    balance = balance + v_points,
    lifetime_earned = lifetime_earned + v_points,
    updated_at = now()
  WHERE user_id = p_user_id
  RETURNING * INTO v_bal;

  BEGIN
    INSERT INTO public.reward_point_ledger (
      user_id, entry_type, points, direction, balance_after, idempotency_key,
      order_id, meeting_id, program_id, shop_id, description, metadata
    ) VALUES (
      p_user_id, p_entry_type, v_points, 'credit', v_bal.balance, v_key,
      p_order_id, p_meeting_id, p_program_id, p_shop_id, p_description,
      coalesce(p_metadata, '{}'::jsonb)
    )
    RETURNING id INTO v_ledger_id;
  EXCEPTION
    WHEN unique_violation THEN
      UPDATE public.reward_point_balances
      SET
        balance = balance - v_points,
        lifetime_earned = greatest(lifetime_earned - v_points, 0),
        updated_at = now()
      WHERE user_id = p_user_id
      RETURNING * INTO v_bal;

      SELECT id INTO v_existing
      FROM public.reward_point_ledger
      WHERE idempotency_key = v_key;

      RETURN jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'ledger_id', v_existing,
        'balance', v_bal.balance
      );
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'ledger_id', v_ledger_id,
    'balance', v_bal.balance,
    'points', v_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reward_points_credit(
  uuid, integer, public.reward_point_ledger_type, text, text, jsonb, uuid, uuid, uuid, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reward_points_credit(
  uuid, integer, public.reward_point_ledger_type, text, text, jsonb, uuid, uuid, uuid, uuid
) TO service_role;

CREATE OR REPLACE FUNCTION public.reward_points_debit(
  p_user_id uuid,
  p_points integer,
  p_entry_type public.reward_point_ledger_type,
  p_idempotency_key text,
  p_description text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_points integer := greatest(coalesce(p_points, 0), 0);
  v_key text := nullif(trim(p_idempotency_key), '');
  v_bal public.reward_point_balances%ROWTYPE;
  v_existing uuid;
  v_ledger_id uuid;
BEGIN
  IF v_points <= 0 OR v_key IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  PERFORM public.reward_points_get_or_create(p_user_id);

  SELECT * INTO v_bal
  FROM public.reward_point_balances
  WHERE user_id = p_user_id
  FOR UPDATE;

  SELECT id INTO v_existing
  FROM public.reward_point_ledger
  WHERE idempotency_key = v_key;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'ledger_id', v_existing,
      'balance', v_bal.balance
    );
  END IF;

  IF v_bal.balance < v_points THEN
    RETURN jsonb_build_object('ok', false, 'error', 'insufficient_points', 'balance', v_bal.balance);
  END IF;

  UPDATE public.reward_point_balances
  SET
    balance = balance - v_points,
    lifetime_redeemed = lifetime_redeemed + CASE WHEN p_entry_type = 'redeem' THEN v_points ELSE 0 END,
    updated_at = now()
  WHERE user_id = p_user_id
  RETURNING * INTO v_bal;

  BEGIN
    INSERT INTO public.reward_point_ledger (
      user_id, entry_type, points, direction, balance_after, idempotency_key, description, metadata
    ) VALUES (
      p_user_id, p_entry_type, v_points, 'debit', v_bal.balance, v_key, p_description,
      coalesce(p_metadata, '{}'::jsonb)
    )
    RETURNING id INTO v_ledger_id;
  EXCEPTION
    WHEN unique_violation THEN
      UPDATE public.reward_point_balances
      SET
        balance = balance + v_points,
        lifetime_redeemed = greatest(
          lifetime_redeemed - CASE WHEN p_entry_type = 'redeem' THEN v_points ELSE 0 END,
          0
        ),
        updated_at = now()
      WHERE user_id = p_user_id
      RETURNING * INTO v_bal;

      SELECT id INTO v_existing
      FROM public.reward_point_ledger
      WHERE idempotency_key = v_key;

      RETURN jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'ledger_id', v_existing,
        'balance', v_bal.balance
      );
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'ledger_id', v_ledger_id,
    'balance', v_bal.balance,
    'points', v_points
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reward_points_debit(
  uuid, integer, public.reward_point_ledger_type, text, text, jsonb
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reward_points_debit(
  uuid, integer, public.reward_point_ledger_type, text, text, jsonb
) TO service_role;

-- ---------------------------------------------------------------------------
-- Redeem ShePoints → wallet INR (100 pts = ₹1, min 500)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reward_points_redeem(p_points integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_points integer := greatest(coalesce(p_points, 0), 0);
  v_inr numeric(14, 2);
  v_debit jsonb;
  v_credit jsonb;
  v_key text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  IF v_points < 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'min_points', 'min', 500);
  END IF;

  -- Round down to whole rupees (multiples of 100 pts)
  v_points := (v_points / 100) * 100;
  IF v_points < 500 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'min_points', 'min', 500);
  END IF;

  v_inr := round((v_points::numeric / 100), 2);
  v_key := 'redeem:' || v_uid::text || ':' || floor(extract(epoch from clock_timestamp()) * 1000)::text;

  v_debit := public.reward_points_debit(
    v_uid, v_points, 'redeem', v_key,
    'Redeemed ShePoints for wallet credit',
    jsonb_build_object('inr', v_inr)
  );

  IF coalesce((v_debit->>'ok')::boolean, false) IS NOT TRUE THEN
    RETURN v_debit;
  END IF;

  v_credit := public.platform_wallet_credit(
    'user'::public.platform_wallet_owner_type,
    v_uid,
    v_inr,
    'points_redeem'::public.platform_wallet_ledger_type,
    'wallet:' || v_key,
    'INR',
    'ShePoints redeemed',
    jsonb_build_object('points', v_points, 'source', 'shepoints_redeem')
  );

  IF coalesce((v_credit->>'ok')::boolean, false) IS NOT TRUE THEN
    -- Best-effort reverse points debit with a new key (rare race)
    PERFORM public.reward_points_credit(
      v_uid, v_points, 'adjustment', v_key || ':rollback',
      'Redeem rollback', jsonb_build_object('reason', 'wallet_credit_failed')
    );
    RETURN jsonb_build_object('ok', false, 'error', coalesce(v_credit->>'error', 'wallet_credit_failed'));
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'points', v_points,
    'inr', v_inr,
    'points_balance', (v_debit->>'balance')::integer,
    'wallet_balance', (v_credit->>'balance')::numeric
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reward_points_redeem(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reward_points_redeem(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- Order cashback + ShePoints (delivered) / clawback
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_order_merchandise_amount(p_order public.orders)
RETURNS numeric
LANGUAGE sql
STABLE
AS $$
  SELECT greatest(
    coalesce(
      nullif(p_order.customer_subtotal_amount, 0),
      nullif(p_order.subtotal_amount, 0),
      nullif(p_order.customer_total_amount, 0),
      nullif(p_order.total_amount, 0),
      0
    ),
    0
  )::numeric;
$$;

CREATE OR REPLACE FUNCTION public.rewards_grant_order_delivered(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_merch numeric(14, 2);
  v_cashback numeric(14, 2);
  v_points integer;
  v_credit jsonb;
  v_pts jsonb;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;

  IF lower(coalesce(v_order.order_status::text, '')) NOT IN ('delivered', 'completed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_delivered');
  END IF;

  v_merch := public.rewards_order_merchandise_amount(v_order);
  IF v_merch < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_merchandise');
  END IF;

  -- 1% cashback, cap ₹100
  v_cashback := least(round(v_merch * 0.01, 2), 100::numeric);
  -- 10 pts per ₹100 spent
  v_points := greatest(floor(v_merch / 100)::integer * 10, 0);

  IF v_cashback >= 0.01 THEN
    v_credit := public.platform_wallet_credit(
      'user'::public.platform_wallet_owner_type,
      v_order.user_id,
      v_cashback,
      'cashback_credit'::public.platform_wallet_ledger_type,
      'cashback:order:' || v_order.id::text,
      coalesce(nullif(trim(v_order.currency), ''), 'INR'),
      'Order cashback (1%, max ₹100)',
      jsonb_build_object(
        'order_id', v_order.id,
        'merchandise', v_merch,
        'rate', 0.01,
        'cap', 100,
        'funding', 'monetization'
      ),
      NULL,
      v_order.id
    );
  ELSE
    v_credit := jsonb_build_object('ok', true, 'skipped', true);
  END IF;

  IF v_points > 0 THEN
    v_pts := public.reward_points_credit(
      v_order.user_id,
      v_points,
      'order_earn',
      'shepoints:order:' || v_order.id::text,
      'ShePoints from order',
      jsonb_build_object('order_id', v_order.id, 'merchandise', v_merch),
      v_order.id
    );
  ELSE
    v_pts := jsonb_build_object('ok', true, 'skipped', true);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'cashback', v_cashback,
    'points', v_points,
    'wallet', v_credit,
    'shepoints', v_pts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rewards_grant_order_delivered(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rewards_grant_order_delivered(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.rewards_clawback_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_ledger public.platform_wallet_ledger%ROWTYPE;
  v_pts public.reward_point_ledger%ROWTYPE;
  v_wallet public.platform_wallets%ROWTYPE;
  v_claw numeric(14, 2);
  v_pts_claw integer;
  v_debit jsonb;
  v_pts_debit jsonb;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;

  SELECT * INTO v_ledger
  FROM public.platform_wallet_ledger
  WHERE idempotency_key = 'cashback:order:' || p_order_id::text
    AND entry_type = 'cashback_credit'
  LIMIT 1;

  IF FOUND
     AND NOT EXISTS (
       SELECT 1 FROM public.platform_wallet_ledger
       WHERE idempotency_key = 'cashback:clawback:order:' || p_order_id::text
     )
  THEN
    v_wallet := public.platform_wallet_get_or_create(
      'user'::public.platform_wallet_owner_type, v_order.user_id, v_ledger.currency
    );
    v_claw := least(v_ledger.amount, greatest(v_wallet.available_balance, 0));
    IF v_claw >= 0.01 THEN
      v_debit := public.platform_wallet_debit(
        'user'::public.platform_wallet_owner_type,
        v_order.user_id,
        v_claw,
        'cashback_clawback'::public.platform_wallet_ledger_type,
        'cashback:clawback:order:' || p_order_id::text,
        v_ledger.currency,
        'Cashback clawback (order reversed)',
        jsonb_build_object(
          'order_id', p_order_id,
          'original_ledger', v_ledger.id,
          'requested', v_ledger.amount,
          'recovered', v_claw
        ),
        p_order_id
      );
    ELSE
      v_debit := jsonb_build_object(
        'ok', false,
        'error', 'insufficient_credit',
        'requested', v_ledger.amount,
        'recovered', 0
      );
    END IF;
  END IF;

  SELECT * INTO v_pts
  FROM public.reward_point_ledger
  WHERE idempotency_key = 'shepoints:order:' || p_order_id::text
    AND entry_type = 'order_earn'
  LIMIT 1;

  IF FOUND
     AND NOT EXISTS (
       SELECT 1 FROM public.reward_point_ledger
       WHERE idempotency_key = 'shepoints:clawback:order:' || p_order_id::text
     )
  THEN
    v_pts_claw := least(
      v_pts.points,
      coalesce((SELECT balance FROM public.reward_point_balances WHERE user_id = v_order.user_id), 0)
    );
    IF v_pts_claw > 0 THEN
      v_pts_debit := public.reward_points_debit(
        v_order.user_id,
        v_pts_claw,
        'clawback',
        'shepoints:clawback:order:' || p_order_id::text,
        'ShePoints clawback (order reversed)',
        jsonb_build_object('order_id', p_order_id, 'requested', v_pts.points, 'recovered', v_pts_claw)
      );
    ELSE
      v_pts_debit := jsonb_build_object('ok', false, 'error', 'insufficient_points', 'recovered', 0);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'wallet', coalesce(v_debit, jsonb_build_object('skipped', true)),
    'shepoints', coalesce(v_pts_debit, jsonb_build_object('skipped', true))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rewards_clawback_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rewards_clawback_order(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.rewards_on_order_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new text := lower(coalesce(NEW.order_status::text, ''));
  v_old text := lower(coalesce(OLD.order_status::text, ''));
BEGIN
  IF v_new IS NOT DISTINCT FROM v_old THEN
    RETURN NEW;
  END IF;

  BEGIN
    IF v_new IN ('delivered', 'completed') AND v_old NOT IN ('delivered', 'completed') THEN
      PERFORM public.rewards_grant_order_delivered(NEW.id);
    END IF;

    IF v_new IN ('cancelled', 'refunded', 'returned', 'rto')
       AND v_old NOT IN ('cancelled', 'refunded', 'returned', 'rto') THEN
      PERFORM public.rewards_clawback_order(NEW.id);
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'rewards_on_order_status_change skipped: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rewards_on_order_status_change ON public.orders;
CREATE TRIGGER trg_rewards_on_order_status_change
  AFTER UPDATE OF order_status ON public.orders
  FOR EACH ROW
  WHEN (OLD.order_status IS DISTINCT FROM NEW.order_status)
  EXECUTE FUNCTION public.rewards_on_order_status_change();

-- ---------------------------------------------------------------------------
-- Co-Work: attend ≥10 min (+25), host with ≥2 attendees (+50)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_on_meeting_ended()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new text := lower(coalesce(NEW.status::text, ''));
  v_old text := lower(coalesce(OLD.status::text, ''));
  r record;
  v_seconds numeric;
  v_attendee_count integer := 0;
BEGIN
  IF v_new IS NOT DISTINCT FROM v_old THEN
    RETURN NEW;
  END IF;

  IF v_new NOT IN ('ended', 'completed') THEN
    RETURN NEW;
  END IF;

  BEGIN
    FOR r IN
      SELECT mp.user_id, mp.is_host, mp.joined_at, mp.left_at
      FROM public.meeting_participants mp
      WHERE mp.meeting_id = NEW.id
        AND mp.user_id IS NOT NULL
        AND lower(coalesce(mp.status::text, '')) NOT IN ('invited', 'declined')
    LOOP
      v_seconds := extract(epoch from (
        coalesce(r.left_at, NEW.ended_at, now()) - coalesce(r.joined_at, NEW.started_at, NEW.ended_at, now())
      ));
      IF v_seconds >= 600 THEN
        v_attendee_count := v_attendee_count + 1;
        PERFORM public.reward_points_credit(
          r.user_id,
          25,
          'cowork_attend',
          'shepoints:cowork:attend:' || NEW.id::text || ':' || r.user_id::text,
          'Co-Work attendance (10+ min)',
          jsonb_build_object('meeting_id', NEW.id, 'seconds', v_seconds),
          NULL,
          NEW.id
        );
      END IF;
    END LOOP;

    IF NEW.host_id IS NOT NULL AND v_attendee_count >= 2 THEN
      PERFORM public.reward_points_credit(
        NEW.host_id,
        50,
        'cowork_host',
        'shepoints:cowork:host:' || NEW.id::text,
        'Co-Work host (2+ attendees)',
        jsonb_build_object('meeting_id', NEW.id, 'attendees', v_attendee_count),
        NULL,
        NEW.id
      );
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'rewards_on_meeting_ended skipped: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rewards_on_meeting_ended ON public.meetings;
CREATE TRIGGER trg_rewards_on_meeting_ended
  AFTER UPDATE OF status ON public.meetings
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.rewards_on_meeting_ended();

-- ---------------------------------------------------------------------------
-- Class complete (+40) via durable completion row
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_class_program_complete(p_program_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inserted boolean := false;
  v_pts jsonb;
BEGIN
  IF v_uid IS NULL OR p_program_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  INSERT INTO public.class_program_completions (user_id, program_id)
  VALUES (v_uid, p_program_id)
  ON CONFLICT (user_id, program_id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  -- ROW_COUNT after INSERT...DO NOTHING: 1 if inserted, 0 if conflict
  IF NOT FOUND OR NOT v_inserted THEN
    -- Re-check: if row exists from this insert attempt conflict, still earn once via idempotency
    NULL;
  END IF;

  v_pts := public.reward_points_credit(
    v_uid,
    40,
    'class_complete',
    'shepoints:class:' || p_program_id::text || ':' || v_uid::text,
    'Class program complete',
    jsonb_build_object('program_id', p_program_id),
    NULL,
    NULL,
    p_program_id
  );

  RETURN jsonb_build_object('ok', true, 'shepoints', v_pts);
END;
$$;

REVOKE ALL ON FUNCTION public.mark_class_program_complete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_class_program_complete(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Community first post / day (+5)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_on_post_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF coalesce(NEW.is_deleted, false) IS TRUE THEN
    RETURN NEW;
  END IF;

  v_day := to_char((coalesce(NEW.published_at, NEW.created_at, now()) AT TIME ZONE 'UTC'), 'YYYY-MM-DD');

  BEGIN
    PERFORM public.reward_points_credit(
      NEW.user_id,
      5,
      'community_post',
      'shepoints:post:day:' || v_day || ':' || NEW.user_id::text,
      'First community post of the day',
      jsonb_build_object('post_id', NEW.id, 'day', v_day, 'post_type', NEW.post_type)
    );
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'rewards_on_post_insert skipped: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rewards_on_post_insert ON public.posts;
CREATE TRIGGER trg_rewards_on_post_insert
  AFTER INSERT ON public.posts
  FOR EACH ROW
  EXECUTE FUNCTION public.rewards_on_post_insert();

-- ---------------------------------------------------------------------------
-- Connection accept (+5 each, cap 10/day per user)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_on_connection_accept()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new text := lower(coalesce(NEW.status::text, ''));
  v_old text := lower(coalesce(OLD.status::text, ''));
  v_day text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
  v_count integer;
BEGIN
  IF v_new IS NOT DISTINCT FROM v_old THEN
    RETURN NEW;
  END IF;
  IF v_new <> 'accepted' THEN
    RETURN NEW;
  END IF;

  BEGIN
    IF NEW.sender_id IS NOT NULL THEN
      SELECT count(*) INTO v_count
      FROM public.reward_point_ledger
      WHERE user_id = NEW.sender_id
        AND entry_type = 'connection_accept'
        AND direction = 'credit'
        AND created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC');
      IF v_count < 10 THEN
        PERFORM public.reward_points_credit(
          NEW.sender_id,
          5,
          'connection_accept',
          'shepoints:connection:' || NEW.id::text || ':sender',
          'Connection accepted',
          jsonb_build_object('connection_id', NEW.id, 'role', 'sender', 'day', v_day)
        );
      END IF;
    END IF;

    IF NEW.receiver_id IS NOT NULL THEN
      SELECT count(*) INTO v_count
      FROM public.reward_point_ledger
      WHERE user_id = NEW.receiver_id
        AND entry_type = 'connection_accept'
        AND direction = 'credit'
        AND created_at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC');
      IF v_count < 10 THEN
        PERFORM public.reward_points_credit(
          NEW.receiver_id,
          5,
          'connection_accept',
          'shepoints:connection:' || NEW.id::text || ':receiver',
          'Connection accepted',
          jsonb_build_object('connection_id', NEW.id, 'role', 'receiver', 'day', v_day)
        );
      END IF;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'rewards_on_connection_accept skipped: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rewards_on_connection_accept ON public.connections;
CREATE TRIGGER trg_rewards_on_connection_accept
  AFTER UPDATE OF status ON public.connections
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.rewards_on_connection_accept();

-- ---------------------------------------------------------------------------
-- Seller shop verified (+100 once)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rewards_on_shop_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(NEW.verified, false) IS TRUE
     AND coalesce(OLD.verified, false) IS NOT TRUE
     AND NEW.user_id IS NOT NULL THEN
    BEGIN
      PERFORM public.reward_points_credit(
        NEW.user_id,
        100,
        'seller_verified',
        'shepoints:shop_verified:' || NEW.id::text,
        'Shop verified',
        jsonb_build_object('shop_id', NEW.id),
        NULL,
        NULL,
        NULL,
        NEW.id
      );
    EXCEPTION
      WHEN OTHERS THEN
        RAISE WARNING 'rewards_on_shop_verified skipped: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rewards_on_shop_verified ON public.shops;
CREATE TRIGGER trg_rewards_on_shop_verified
  AFTER UPDATE OF verified ON public.shops
  FOR EACH ROW
  WHEN (OLD.verified IS DISTINCT FROM NEW.verified)
  EXECUTE FUNCTION public.rewards_on_shop_verified();

-- ---------------------------------------------------------------------------
-- Admin adjust + KPI snapshot
-- ---------------------------------------------------------------------------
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

REVOKE ALL ON FUNCTION public.admin_reward_points_adjust(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_reward_points_adjust(uuid, integer, text) TO authenticated;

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

REVOKE ALL ON FUNCTION public.admin_rewards_kpi_snapshot(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_rewards_kpi_snapshot(integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- Fix mark_class_program_complete insert detection
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_class_program_complete(p_program_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_pts jsonb;
BEGIN
  IF v_uid IS NULL OR p_program_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  INSERT INTO public.class_program_completions (user_id, program_id)
  VALUES (v_uid, p_program_id)
  ON CONFLICT (user_id, program_id) DO NOTHING;

  -- Idempotent ShePoints credit (safe on repeat completes)
  v_pts := public.reward_points_credit(
    v_uid,
    40,
    'class_complete',
    'shepoints:class:' || p_program_id::text || ':' || v_uid::text,
    'Class program complete',
    jsonb_build_object('program_id', p_program_id),
    NULL,
    NULL,
    p_program_id
  );

  RETURN jsonb_build_object('ok', true, 'shepoints', v_pts);
END;
$$;

-- ---------------------------------------------------------------------------
-- Push / in-app templates for earn moments
-- ---------------------------------------------------------------------------
INSERT INTO public.notification_templates (
  template_key,
  category,
  platform,
  title_template,
  message_template,
  action_url_template,
  default_channels,
  default_priority,
  is_active
)
VALUES
(
  'rewards_cashback_landed',
  'transactional',
  'marketplace',
  'Cashback landed — ₹{{amount}}',
  'Your order earned ₹{{amount}} cashback (sellers keep 100%). Open Rewards to see balance.',
  '/rewards',
  ARRAY['in_app', 'push']::text[],
  3,
  true
),
(
  'rewards_shepoints_earned',
  'engagement',
  'marketplace',
  '+{{points}} ShePoints',
  '{{reason}} Redeem 100 pts = ₹1 from the Rewards hub.',
  '/rewards',
  ARRAY['in_app', 'push']::text[],
  2,
  true
),
(
  'rewards_redeem_ready',
  'engagement',
  'marketplace',
  'You’re ready to redeem',
  'You have {{points}} ShePoints (≈ ₹{{inr}}). Redeem to wallet and use at checkout.',
  '/rewards',
  ARRAY['in_app', 'push']::text[],
  2,
  true
)
ON CONFLICT (template_key) DO UPDATE SET
  title_template = EXCLUDED.title_template,
  message_template = EXCLUDED.message_template,
  action_url_template = EXCLUDED.action_url_template,
  default_channels = EXCLUDED.default_channels,
  is_active = true,
  updated_at = now();

-- Soft notify after order rewards (ignore template/push failures)
CREATE OR REPLACE FUNCTION public.rewards_grant_order_delivered(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_merch numeric(14, 2);
  v_cashback numeric(14, 2);
  v_points integer;
  v_credit jsonb;
  v_pts jsonb;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND OR v_order.user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;

  IF lower(coalesce(v_order.order_status::text, '')) NOT IN ('delivered', 'completed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_delivered');
  END IF;

  v_merch := public.rewards_order_merchandise_amount(v_order);
  IF v_merch < 1 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_merchandise');
  END IF;

  v_cashback := least(round(v_merch * 0.01, 2), 100::numeric);
  v_points := greatest(floor(v_merch / 100)::integer * 10, 0);

  IF v_cashback >= 0.01 THEN
    v_credit := public.platform_wallet_credit(
      'user'::public.platform_wallet_owner_type,
      v_order.user_id,
      v_cashback,
      'cashback_credit'::public.platform_wallet_ledger_type,
      'cashback:order:' || v_order.id::text,
      coalesce(nullif(trim(v_order.currency), ''), 'INR'),
      'Order cashback (1%, max ₹100)',
      jsonb_build_object(
        'order_id', v_order.id,
        'merchandise', v_merch,
        'rate', 0.01,
        'cap', 100,
        'funding', 'monetization'
      ),
      NULL,
      v_order.id
    );
    IF coalesce((v_credit->>'ok')::boolean, false) AND coalesce((v_credit->>'duplicate')::boolean, false) IS NOT TRUE THEN
      BEGIN
        PERFORM public.create_notification_from_template(
          'rewards_cashback_landed',
          v_order.user_id,
          jsonb_build_object('amount', to_char(v_cashback, 'FM9999990.00')),
          'order',
          v_order.id
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
  ELSE
    v_credit := jsonb_build_object('ok', true, 'skipped', true);
  END IF;

  IF v_points > 0 THEN
    v_pts := public.reward_points_credit(
      v_order.user_id,
      v_points,
      'order_earn',
      'shepoints:order:' || v_order.id::text,
      'ShePoints from order',
      jsonb_build_object('order_id', v_order.id, 'merchandise', v_merch),
      v_order.id
    );
    IF coalesce((v_pts->>'ok')::boolean, false) AND coalesce((v_pts->>'duplicate')::boolean, false) IS NOT TRUE THEN
      BEGIN
        PERFORM public.create_notification_from_template(
          'rewards_shepoints_earned',
          v_order.user_id,
          jsonb_build_object(
            'points', v_points::text,
            'reason', 'Order delivered.'
          ),
          'order',
          v_order.id
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
  ELSE
    v_pts := jsonb_build_object('ok', true, 'skipped', true);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'cashback', v_cashback,
    'points', v_points,
    'wallet', v_credit,
    'shepoints', v_pts
  );
END;
$$;
