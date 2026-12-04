-- Fix: reward_point_ledger unique(idempotency_key) races were aborting parent
-- writes (e.g. community reposts). Serialize per-user via FOR UPDATE, treat
-- unique_violation as idempotent success, and never let reward triggers fail
-- the primary action.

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

-- Soft-fail wrappers: rewards must never block posts / connections / shops / meetings / orders.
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
