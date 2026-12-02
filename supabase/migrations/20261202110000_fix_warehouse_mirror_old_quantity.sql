-- Checkout fails with: record "old" has no field "quantity"
-- when inventory reservation updates listing_variations.stock.
-- Shared trigger fn used CASE OLD.quantity / OLD.stock; PL/pgSQL resolves
-- both arms against the firing table, so variations (stock only) crash.
-- Read qty via to_jsonb so the same function is safe on both tables.

CREATE OR REPLACE FUNCTION public._mirror_listing_qty_to_warehouse_inventory()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old integer;
  v_new integer;
  v_delta integer;
  v_left integer;
  v_take integer;
  r record;
  v_default_wh uuid;
  v_shop_id uuid;
  v_old_json jsonb;
  v_new_json jsonb;
BEGIN
  IF current_setting('app.skip_wh_mirror', true) = '1' THEN
    RETURN NEW;
  END IF;

  v_old_json := to_jsonb(OLD);
  v_new_json := to_jsonb(NEW);

  IF TG_TABLE_NAME = 'listings' THEN
    v_old := NULLIF(v_old_json->>'quantity', '')::integer;
    v_new := NULLIF(v_new_json->>'quantity', '')::integer;
  ELSIF TG_TABLE_NAME = 'listing_variations' THEN
    v_old := NULLIF(v_old_json->>'stock', '')::integer;
    v_new := NULLIF(v_new_json->>'stock', '')::integer;
  ELSE
    RETURN NEW;
  END IF;

  IF v_old IS NULL OR v_new IS NULL OR v_old IS NOT DISTINCT FROM v_new THEN
    RETURN NEW;
  END IF;

  -- Only act when warehouse inventory rows already exist for this SKU.
  IF TG_TABLE_NAME = 'listings' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.warehouse_inventory
      WHERE listing_id = NEW.id AND variant_id IS NULL AND coalesce(is_active, true)
    ) THEN
      RETURN NEW;
    END IF;
    v_shop_id := NEW.shop_id;
  ELSE
    IF NOT EXISTS (
      SELECT 1 FROM public.warehouse_inventory
      WHERE listing_id = NEW.listing_id AND variant_id = NEW.id AND coalesce(is_active, true)
    ) THEN
      RETURN NEW;
    END IF;
    SELECT shop_id INTO v_shop_id FROM public.listings WHERE id = NEW.listing_id;
  END IF;

  v_delta := v_new - v_old;

  SELECT w.id INTO v_default_wh
  FROM public.warehouses w
  WHERE w.shop_id = v_shop_id AND w.status = 'active'
  ORDER BY w.is_default DESC, w.is_primary DESC, w.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_delta < 0 THEN
    v_left := -v_delta;
    FOR r IN
      SELECT wi.id, wi.available_quantity
      FROM public.warehouse_inventory wi
      JOIN public.warehouses w ON w.id = wi.warehouse_id
      WHERE wi.listing_id = CASE WHEN TG_TABLE_NAME = 'listings' THEN NEW.id ELSE NEW.listing_id END
        AND wi.variant_id IS NOT DISTINCT FROM CASE WHEN TG_TABLE_NAME = 'listings' THEN NULL ELSE NEW.id END
        AND coalesce(wi.is_active, true)
      ORDER BY (w.id = v_default_wh) DESC, w.is_default DESC, wi.available_quantity DESC
      FOR UPDATE OF wi
    LOOP
      EXIT WHEN v_left <= 0;
      v_take := LEAST(r.available_quantity, v_left);
      UPDATE public.warehouse_inventory
      SET available_quantity = available_quantity - v_take,
          updated_at = now(),
          status = CASE
            WHEN available_quantity - v_take <= 0 THEN 'out_of_stock'::inventory_status_enum
            ELSE status
          END
      WHERE id = r.id;
      v_left := v_left - v_take;
    END LOOP;
  ELSIF v_delta > 0 THEN
    UPDATE public.warehouse_inventory wi
    SET available_quantity = wi.available_quantity + v_delta,
        updated_at = now(),
        status = 'in_stock'::inventory_status_enum,
        last_restocked_at = now()
    WHERE wi.id = (
      SELECT wi2.id
      FROM public.warehouse_inventory wi2
      JOIN public.warehouses w ON w.id = wi2.warehouse_id
      WHERE wi2.listing_id = CASE WHEN TG_TABLE_NAME = 'listings' THEN NEW.id ELSE NEW.listing_id END
        AND wi2.variant_id IS NOT DISTINCT FROM CASE WHEN TG_TABLE_NAME = 'listings' THEN NULL ELSE NEW.id END
        AND coalesce(wi2.is_active, true)
      ORDER BY (w.id = v_default_wh) DESC, w.is_default DESC
      LIMIT 1
    );
  END IF;

  RETURN NEW;
END;
$$;
