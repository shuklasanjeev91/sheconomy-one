export const CATALOG_SYNC_PROVIDERS = {
  SHOPIFY: 'shopify',
  WOOCOMMERCE: 'woocommerce',
  MAGENTO: 'magento',
  AMAZON: 'amazon',
  FLIPKART: 'flipkart',
  BIGCOMMERCE: 'bigcommerce',
  ETSY: 'etsy',
  CUSTOM_API: 'custom_api',
} as const

export type CatalogSyncProvider =
  (typeof CATALOG_SYNC_PROVIDERS)[keyof typeof CATALOG_SYNC_PROVIDERS]

export const CATALOG_SYNC_CONNECTION_STATUS = {
  ACTIVE: 'active',
  PAUSED: 'paused',
  ERROR: 'error',
  DISCONNECTED: 'disconnected',
} as const

export type CatalogSyncConnectionStatus =
  (typeof CATALOG_SYNC_CONNECTION_STATUS)[keyof typeof CATALOG_SYNC_CONNECTION_STATUS]

export type CatalogSyncConnection = {
  id: string
  shop_id: string
  provider: CatalogSyncProvider
  status: CatalogSyncConnectionStatus
  store_domain: string | null
  store_base_url: string | null
  marketplace_id?: string | null
  seller_id?: string | null
  sync_inventory: boolean
  sync_catalog: boolean
  interval_minutes: number
  last_synced_at: string | null
  last_error: string | null
}

export type CatalogSyncRun = {
  id: string
  connection_id: string
  shop_id: string
  provider: CatalogSyncProvider
  trigger: 'manual' | 'connect' | 'webhook' | 'cron'
  mode: 'full' | 'inventory'
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  products_seen: number
  created_count: number
  updated_count: number
  skipped_count: number
  error_count: number
  error_summary: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export type CatalogSyncHubTab =
  | 'spreadsheet'
  | 'shopify'
  | 'woocommerce'
  | 'magento'
  | 'amazon'
  | 'flipkart'
  | 'bigcommerce'
  | 'etsy'
  | 'custom_api'

export const CATALOG_SYNC_PROVIDER_META: Record<
  Exclude<CatalogSyncHubTab, 'spreadsheet'>,
  { label: string; short: string }
> = {
  shopify: { label: 'Shopify', short: 'Shopify' },
  woocommerce: { label: 'WooCommerce', short: 'Woo' },
  magento: { label: 'Magento', short: 'Magento' },
  amazon: { label: 'Amazon', short: 'Amazon' },
  flipkart: { label: 'Flipkart', short: 'Flipkart' },
  bigcommerce: { label: 'BigCommerce', short: 'BigC' },
  etsy: { label: 'Etsy', short: 'Etsy' },
  custom_api: { label: 'Other CMS / feed', short: 'Custom' },
}
