-- Vendor catalog sync: Shopify / WooCommerce connections, external ID map, sync runs.

CREATE TABLE IF NOT EXISTS public.shop_catalog_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('shopify', 'woocommerce')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'error', 'disconnected')),
  store_domain text,
  store_base_url text,
  provider_shop_id text,
  access_token_ciphertext text,
  access_token_iv text,
  access_token_tag text,
  consumer_key_ciphertext text,
  consumer_key_iv text,
  consumer_key_tag text,
  consumer_secret_ciphertext text,
  consumer_secret_iv text,
  consumer_secret_tag text,
  scopes text[] NOT NULL DEFAULT '{}'::text[],
  sync_inventory boolean NOT NULL DEFAULT true,
  sync_catalog boolean NOT NULL DEFAULT true,
  interval_minutes integer NOT NULL DEFAULT 15
    CHECK (interval_minutes >= 5 AND interval_minutes <= 1440),
  webhook_secret text,
  last_synced_at timestamptz,
  last_error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, provider)
);

CREATE TABLE IF NOT EXISTS public.shop_catalog_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('shopify')),
  state_hash text NOT NULL UNIQUE,
  store_domain text NOT NULL,
  redirect_to text,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shop_catalog_oauth_states_expiry_idx
  ON public.shop_catalog_oauth_states (expires_at);

CREATE TABLE IF NOT EXISTS public.shop_catalog_external_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.shop_catalog_connections(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('shopify', 'woocommerce')),
  external_product_id text NOT NULL,
  external_variant_id text,
  listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL,
  variation_id uuid REFERENCES public.listing_variations(id) ON DELETE SET NULL,
  external_hash text,
  remote_status text NOT NULL DEFAULT 'active'
    CHECK (remote_status IN ('active', 'inactive', 'deleted')),
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connection_id, external_product_id, external_variant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS shop_catalog_external_items_product_only_uidx
  ON public.shop_catalog_external_items (connection_id, external_product_id)
  WHERE external_variant_id IS NULL;

CREATE INDEX IF NOT EXISTS shop_catalog_external_items_listing_idx
  ON public.shop_catalog_external_items (listing_id);

CREATE INDEX IF NOT EXISTS shop_catalog_external_items_connection_idx
  ON public.shop_catalog_external_items (connection_id);

CREATE TABLE IF NOT EXISTS public.shop_catalog_sync_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.shop_catalog_connections(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('shopify', 'woocommerce')),
  trigger text NOT NULL DEFAULT 'manual'
    CHECK (trigger IN ('manual', 'connect', 'webhook', 'cron')),
  mode text NOT NULL DEFAULT 'full'
    CHECK (mode IN ('full', 'inventory')),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  products_seen integer NOT NULL DEFAULT 0,
  created_count integer NOT NULL DEFAULT 0,
  updated_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  error_count integer NOT NULL DEFAULT 0,
  error_summary text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shop_catalog_sync_runs_connection_idx
  ON public.shop_catalog_sync_runs (connection_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_shop_catalog_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shop_catalog_connections_updated ON public.shop_catalog_connections;
CREATE TRIGGER trg_shop_catalog_connections_updated
  BEFORE UPDATE ON public.shop_catalog_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_shop_catalog_updated_at();

DROP TRIGGER IF EXISTS trg_shop_catalog_external_items_updated ON public.shop_catalog_external_items;
CREATE TRIGGER trg_shop_catalog_external_items_updated
  BEFORE UPDATE ON public.shop_catalog_external_items
  FOR EACH ROW EXECUTE FUNCTION public.set_shop_catalog_updated_at();

ALTER TABLE public.shop_catalog_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_catalog_oauth_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_catalog_external_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_catalog_sync_runs ENABLE ROW LEVEL SECURITY;

-- Owners can read their connections (never expose ciphertext via select of secret cols —
-- client selects non-secret columns only; RLS still scopes by shop ownership).
DROP POLICY IF EXISTS shop_catalog_connections_select_owner ON public.shop_catalog_connections;
CREATE POLICY shop_catalog_connections_select_owner ON public.shop_catalog_connections
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS shop_catalog_connections_update_owner ON public.shop_catalog_connections;
CREATE POLICY shop_catalog_connections_update_owner ON public.shop_catalog_connections
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.user_id = (SELECT auth.uid())
    )
  );

-- Inserts/deletes go through edge functions (service role).

DROP POLICY IF EXISTS shop_catalog_external_items_select_owner ON public.shop_catalog_external_items;
CREATE POLICY shop_catalog_external_items_select_owner ON public.shop_catalog_external_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS shop_catalog_sync_runs_select_owner ON public.shop_catalog_sync_runs;
CREATE POLICY shop_catalog_sync_runs_select_owner ON public.shop_catalog_sync_runs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shops s
      WHERE s.id = shop_id AND s.user_id = (SELECT auth.uid())
    )
  );

-- OAuth states: no client access (service role only).
REVOKE ALL ON public.shop_catalog_oauth_states FROM authenticated, anon;

COMMENT ON TABLE public.shop_catalog_connections IS
  'External store connections for inbound catalog/inventory sync (Shopify, WooCommerce).';
COMMENT ON TABLE public.shop_catalog_external_items IS
  'Maps external product/variant IDs to SHEconomy listings/variations.';
COMMENT ON TABLE public.shop_catalog_sync_runs IS
  'History of catalog sync jobs (manual, connect, webhook, cron).';

-- Periodic inventory poller (Woo + Shopify safety net).
DO $$
DECLARE
  v_project_url text;
  v_secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    RETURN;
  END IF;

  BEGIN
    SELECT decrypted_secret INTO v_project_url
    FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_project_url := NULL;
  END;

  BEGIN
    SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'notification_cron_secret' LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_secret := NULL;
  END;

  IF v_project_url IS NULL OR v_secret IS NULL THEN
    RAISE NOTICE 'catalog-sync-cron skipped: missing vault secrets';
    RETURN;
  END IF;

  PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'catalog-sync-cron';
  PERFORM cron.schedule(
    'catalog-sync-cron',
    '*/15 * * * *',
    format(
      $cron$
      SELECT net.http_post(
        url := %L || '/functions/v1/catalog-sync-cron',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-secret', %L
        ),
        body := '{}'::jsonb
      );
      $cron$,
      rtrim(v_project_url, '/'),
      v_secret
    )
  );
END $$;
