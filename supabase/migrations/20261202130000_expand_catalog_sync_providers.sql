-- Expand catalog sync to Magento, Amazon, Flipkart, BigCommerce, Etsy, and custom API feeds.

ALTER TABLE public.shop_catalog_connections
  DROP CONSTRAINT IF EXISTS shop_catalog_connections_provider_check;

ALTER TABLE public.shop_catalog_connections
  ADD CONSTRAINT shop_catalog_connections_provider_check
  CHECK (provider IN (
    'shopify',
    'woocommerce',
    'magento',
    'amazon',
    'flipkart',
    'bigcommerce',
    'etsy',
    'custom_api'
  ));

ALTER TABLE public.shop_catalog_external_items
  DROP CONSTRAINT IF EXISTS shop_catalog_external_items_provider_check;

ALTER TABLE public.shop_catalog_external_items
  ADD CONSTRAINT shop_catalog_external_items_provider_check
  CHECK (provider IN (
    'shopify',
    'woocommerce',
    'magento',
    'amazon',
    'flipkart',
    'bigcommerce',
    'etsy',
    'custom_api'
  ));

ALTER TABLE public.shop_catalog_sync_runs
  DROP CONSTRAINT IF EXISTS shop_catalog_sync_runs_provider_check;

ALTER TABLE public.shop_catalog_sync_runs
  ADD CONSTRAINT shop_catalog_sync_runs_provider_check
  CHECK (provider IN (
    'shopify',
    'woocommerce',
    'magento',
    'amazon',
    'flipkart',
    'bigcommerce',
    'etsy',
    'custom_api'
  ));

ALTER TABLE public.shop_catalog_connections
  ADD COLUMN IF NOT EXISTS refresh_token_ciphertext text,
  ADD COLUMN IF NOT EXISTS refresh_token_iv text,
  ADD COLUMN IF NOT EXISTS refresh_token_tag text,
  ADD COLUMN IF NOT EXISTS marketplace_id text,
  ADD COLUMN IF NOT EXISTS seller_id text,
  ADD COLUMN IF NOT EXISTS api_path text,
  ADD COLUMN IF NOT EXISTS extra_config jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.shop_catalog_connections.marketplace_id IS
  'Amazon marketplace id, Flipkart marketplace, or similar channel id.';
COMMENT ON COLUMN public.shop_catalog_connections.seller_id IS
  'Amazon seller id, Flipkart seller id, Etsy shop id, BigCommerce store hash.';
COMMENT ON COLUMN public.shop_catalog_connections.api_path IS
  'Optional Magento store code / custom feed path.';
COMMENT ON COLUMN public.shop_catalog_connections.extra_config IS
  'Non-secret connector options (region, locale, feed format).';
