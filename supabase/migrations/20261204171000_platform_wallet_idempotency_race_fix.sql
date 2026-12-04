-- Harden platform_wallet_credit/debit against idempotency races
-- (same class of bug as reward_point_ledger on community repost).

CREATE OR REPLACE FUNCTION public.platform_wallet_credit(
  p_owner_type public.platform_wallet_owner_type,
  p_owner_id uuid,
  p_amount numeric,
  p_entry_type public.platform_wallet_ledger_type,
  p_idempotency_key text,
  p_currency text DEFAULT 'INR',
  p_description text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_topup_id uuid DEFAULT NULL,
  p_order_id uuid DEFAULT NULL,
  p_shop_id uuid DEFAULT NULL,
  p_campaign_id uuid DEFAULT NULL,
  p_referral_reward_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric(14, 2) := round(coalesce(p_amount, 0)::numeric, 2);
  v_key text := nullif(trim(p_idempotency_key), '');
  v_wallet public.platform_wallets%ROWTYPE;
  v_existing uuid;
  v_ledger_id uuid;
BEGIN
  IF v_amount <= 0 OR v_key IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  v_wallet := public.platform_wallet_get_or_create(p_owner_type, p_owner_id, p_currency);

  SELECT * INTO v_wallet
  FROM public.platform_wallets
  WHERE id = v_wallet.id
  FOR UPDATE;

  SELECT id INTO v_existing
  FROM public.platform_wallet_ledger
  WHERE idempotency_key = v_key;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'ledger_id', v_existing,
      'wallet_id', v_wallet.id,
      'balance', v_wallet.available_balance
    );
  END IF;

  UPDATE public.platform_wallets
  SET available_balance = available_balance + v_amount, updated_at = now()
  WHERE id = v_wallet.id
  RETURNING * INTO v_wallet;

  BEGIN
    INSERT INTO public.platform_wallet_ledger (
      wallet_id, owner_type, owner_id, entry_type, amount, currency, direction,
      balance_after, idempotency_key, topup_id, order_id, shop_id, campaign_id,
      referral_reward_id, description, metadata
    ) VALUES (
      v_wallet.id, p_owner_type, p_owner_id, p_entry_type, v_amount,
      upper(coalesce(nullif(trim(p_currency), ''), v_wallet.currency)),
      'credit', v_wallet.available_balance, v_key, p_topup_id, p_order_id, p_shop_id,
      p_campaign_id, p_referral_reward_id, p_description, coalesce(p_metadata, '{}'::jsonb)
    )
    RETURNING id INTO v_ledger_id;
  EXCEPTION
    WHEN unique_violation THEN
      UPDATE public.platform_wallets
      SET available_balance = available_balance - v_amount, updated_at = now()
      WHERE id = v_wallet.id
      RETURNING * INTO v_wallet;

      SELECT id INTO v_existing
      FROM public.platform_wallet_ledger
      WHERE idempotency_key = v_key;

      RETURN jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'ledger_id', v_existing,
        'wallet_id', v_wallet.id,
        'balance', v_wallet.available_balance
      );
  END;

  RETURN jsonb_build_object(
    'ok', true,
    'wallet_id', v_wallet.id,
    'ledger_id', v_ledger_id,
    'balance', v_wallet.available_balance,
    'amount', v_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_wallet_credit(
  public.platform_wallet_owner_type, uuid, numeric, public.platform_wallet_ledger_type,
  text, text, text, jsonb, uuid, uuid, uuid, uuid, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.platform_wallet_credit(
  public.platform_wallet_owner_type, uuid, numeric, public.platform_wallet_ledger_type,
  text, text, text, jsonb, uuid, uuid, uuid, uuid, uuid
) TO service_role;

CREATE OR REPLACE FUNCTION public.platform_wallet_debit(
  p_owner_type public.platform_wallet_owner_type,
  p_owner_id uuid,
  p_amount numeric,
  p_entry_type public.platform_wallet_ledger_type,
  p_idempotency_key text,
  p_currency text DEFAULT 'INR',
  p_description text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb,
  p_order_id uuid DEFAULT NULL,
  p_shop_id uuid DEFAULT NULL,
  p_campaign_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_amount numeric(14, 2) := round(coalesce(p_amount, 0)::numeric, 2);
  v_key text := nullif(trim(p_idempotency_key), '');
  v_wallet public.platform_wallets%ROWTYPE;
  v_existing uuid;
  v_ledger_id uuid;
BEGIN
  IF v_amount <= 0 OR v_key IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_args');
  END IF;

  v_wallet := public.platform_wallet_get_or_create(p_owner_type, p_owner_id, p_currency);

  SELECT * INTO v_wallet
  FROM public.platform_wallets
  WHERE id = v_wallet.id
  FOR UPDATE;

  SELECT id INTO v_existing
  FROM public.platform_wallet_ledger
  WHERE idempotency_key = v_key;
  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', true,
      'duplicate', true,
      'ledger_id', v_existing,
      'wallet_id', v_wallet.id,
      'balance', v_wallet.available_balance
    );
  END IF;

  IF v_wallet.available_balance < v_amount THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'insufficient_credit',
      'balance', v_wallet.available_balance,
      'required', v_amount
    );
  END IF;

  UPDATE public.platform_wallets
  SET available_balance = available_balance - v_amount, updated_at = now()
  WHERE id = v_wallet.id
  RETURNING * INTO v_wallet;

  BEGIN
    INSERT INTO public.platform_wallet_ledger (
      wallet_id, owner_type, owner_id, entry_type, amount, currency, direction,
      balance_after, idempotency_key, order_id, shop_id, campaign_id, description, metadata
    ) VALUES (
      v_wallet.id, p_owner_type, p_owner_id, p_entry_type, v_amount,
      upper(coalesce(nullif(trim(p_currency), ''), v_wallet.currency)),
      'debit', v_wallet.available_balance, v_key, p_order_id, p_shop_id, p_campaign_id,
      p_description, coalesce(p_metadata, '{}'::jsonb)
    )
    RETURNING id INTO v_ledger_id;
  EXCEPTION
    WHEN unique_violation THEN
      UPDATE public.platform_wallets
      SET available_balance = available_balance + v_amount, updated_at = now()
      WHERE id = v_wallet.id
      RETURNING * INTO v_wallet;

      SELECT id INTO v_existing
      FROM public.platform_wallet_ledger
      WHERE idempotency_key = v_key;

      RETURN jsonb_build_object(
        'ok', true,
        'duplicate', true,
        'ledger_id', v_existing,
        'wallet_id', v_wallet.id,
        'balance', v_wallet.available_balance
      );
  END;

  -- Keep EasyShip credit mirror in sync during cutover (no second balance check).
  IF p_entry_type = 'spend_shipping' AND p_owner_type = 'shop' THEN
    INSERT INTO public.easyship_shipping_credits (shop_id, balance_amount, currency, updated_at)
    VALUES (p_owner_id, 0, v_wallet.currency, now())
    ON CONFLICT (shop_id) DO NOTHING;

    UPDATE public.easyship_shipping_credits
    SET
      balance_amount = greatest(0, balance_amount - v_amount),
      currency = v_wallet.currency,
      updated_at = now()
    WHERE shop_id = p_owner_id;

    INSERT INTO public.easyship_shipping_credit_ledger (
      shop_id, order_id, entry_type, amount, currency, easyship_shipment_id, idempotency_key, payload
    ) VALUES (
      p_owner_id,
      p_order_id,
      'debit_label',
      v_amount,
      v_wallet.currency,
      nullif(trim(coalesce(p_metadata->>'easyship_shipment_id', '')), ''),
      'mirror:' || v_key,
      coalesce(p_metadata, '{}'::jsonb)
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'wallet_id', v_wallet.id,
    'ledger_id', v_ledger_id,
    'balance', v_wallet.available_balance,
    'amount', v_amount
  );
END;
$$;

REVOKE ALL ON FUNCTION public.platform_wallet_debit(
  public.platform_wallet_owner_type, uuid, numeric, public.platform_wallet_ledger_type,
  text, text, text, jsonb, uuid, uuid, uuid
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.platform_wallet_debit(
  public.platform_wallet_owner_type, uuid, numeric, public.platform_wallet_ledger_type,
  text, text, text, jsonb, uuid, uuid, uuid
) TO service_role;
