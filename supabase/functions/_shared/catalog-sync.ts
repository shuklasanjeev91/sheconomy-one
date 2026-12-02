import { createClient, type SupabaseClient, type User } from 'jsr:@supabase/supabase-js@2'
import { decryptCatalogSecret, type CatalogCiphertext } from './catalog-crypto.ts'

export const CATALOG_PROVIDERS = [
  'shopify',
  'woocommerce',
  'magento',
  'amazon',
  'flipkart',
  'bigcommerce',
  'etsy',
  'custom_api',
] as const

export type CatalogProvider = (typeof CATALOG_PROVIDERS)[number]

export const catalogCorsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-cron-secret, x-shopify-hmac-sha256, x-shopify-topic, x-shopify-shop-domain',
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...catalogCorsHeaders, 'Content-Type': 'application/json' },
  })
}

export function serviceClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  )
}

export async function authenticatedUser(req: Request): Promise<User | null> {
  const authorization = req.headers.get('Authorization')
  if (!authorization) return null
  const client = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { global: { headers: { Authorization: authorization } } },
  )
  const { data } = await client.auth.getUser()
  return data.user ?? null
}

export function parseCatalogProvider(value: unknown): CatalogProvider | null {
  return typeof value === 'string' && (CATALOG_PROVIDERS as readonly string[]).includes(value)
    ? (value as CatalogProvider)
    : null
}

export async function assertShopOwner(
  admin: SupabaseClient,
  shopId: string,
  userId: string,
): Promise<boolean> {
  const { data } = await admin
    .from('shops')
    .select('id')
    .eq('id', shopId)
    .eq('user_id', userId)
    .maybeSingle()
  return Boolean(data?.id)
}

export type CatalogConnectionRow = {
  id: string
  shop_id: string
  provider: CatalogProvider
  status: string
  store_domain: string | null
  store_base_url: string | null
  provider_shop_id: string | null
  access_token_ciphertext: string | null
  access_token_iv: string | null
  access_token_tag: string | null
  consumer_key_ciphertext: string | null
  consumer_key_iv: string | null
  consumer_key_tag: string | null
  consumer_secret_ciphertext: string | null
  consumer_secret_iv: string | null
  consumer_secret_tag: string | null
  refresh_token_ciphertext: string | null
  refresh_token_iv: string | null
  refresh_token_tag: string | null
  marketplace_id: string | null
  seller_id: string | null
  api_path: string | null
  extra_config: Record<string, unknown> | null
  sync_inventory: boolean
  sync_catalog: boolean
  interval_minutes: number
  webhook_secret: string | null
  last_synced_at: string | null
  last_error: string | null
}

export async function loadConnection(
  admin: SupabaseClient,
  connectionId: string,
): Promise<CatalogConnectionRow | null> {
  const { data } = await admin
    .from('shop_catalog_connections')
    .select('*')
    .eq('id', connectionId)
    .maybeSingle()
  return (data as CatalogConnectionRow | null) ?? null
}

export async function decryptAccessToken(row: CatalogConnectionRow): Promise<string | null> {
  if (!row.access_token_ciphertext || !row.access_token_iv || !row.access_token_tag) return null
  return decryptCatalogSecret({
    ciphertext: row.access_token_ciphertext,
    iv: row.access_token_iv,
    tag: row.access_token_tag,
  })
}

export async function decryptRefreshToken(row: CatalogConnectionRow): Promise<string | null> {
  if (!row.refresh_token_ciphertext || !row.refresh_token_iv || !row.refresh_token_tag) return null
  return decryptCatalogSecret({
    ciphertext: row.refresh_token_ciphertext,
    iv: row.refresh_token_iv,
    tag: row.refresh_token_tag,
  })
}

export async function decryptWooCredentials(row: CatalogConnectionRow): Promise<{
  key: string
  secret: string
} | null> {
  if (
    !row.consumer_key_ciphertext ||
    !row.consumer_key_iv ||
    !row.consumer_key_tag ||
    !row.consumer_secret_ciphertext ||
    !row.consumer_secret_iv ||
    !row.consumer_secret_tag
  ) {
    return null
  }
  const key = await decryptCatalogSecret({
    ciphertext: row.consumer_key_ciphertext,
    iv: row.consumer_key_iv,
    tag: row.consumer_key_tag,
  })
  const secret = await decryptCatalogSecret({
    ciphertext: row.consumer_secret_ciphertext,
    iv: row.consumer_secret_iv,
    tag: row.consumer_secret_tag,
  })
  return { key, secret }
}

export function shopifyApiVersion() {
  return Deno.env.get('SHOPIFY_API_VERSION') || '2024-10'
}

export function shopifyAppCredentials() {
  const apiKey = Deno.env.get('SHOPIFY_API_KEY') ?? ''
  const apiSecret = Deno.env.get('SHOPIFY_API_SECRET') ?? ''
  if (!apiKey || !apiSecret) {
    throw new Error('SHOPIFY_API_KEY and SHOPIFY_API_SECRET are not configured')
  }
  return { apiKey, apiSecret }
}

export function shopifyOauthCallbackUrl() {
  const explicit = Deno.env.get('CATALOG_SHOPIFY_OAUTH_CALLBACK_URL')
  if (explicit) return explicit
  const base = Deno.env.get('SUPABASE_URL')
  if (!base) throw new Error('SUPABASE_URL is not configured')
  return `${base}/functions/v1/catalog-oauth-callback`
}

export const SHOPIFY_SCOPES = ['read_products', 'read_inventory'] as const

export function normalizeShopifyDomain(raw: string): string | null {
  let value = raw.trim().toLowerCase()
  if (!value) return null
  value = value.replace(/^https?:\/\//, '').replace(/\/+$/, '')
  if (value.includes('/')) value = value.split('/')[0]
  if (!value.includes('.')) value = `${value}.myshopify.com`
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(value)) return null
  return value
}

export function normalizeWooBaseUrl(raw: string): string | null {
  let value = raw.trim()
  if (!value) return null
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return `${url.protocol}//${url.host}`
  } catch {
    return null
  }
}

export function publicConnectionView(row: CatalogConnectionRow) {
  return {
    id: row.id,
    shop_id: row.shop_id,
    provider: row.provider,
    status: row.status,
    store_domain: row.store_domain,
    store_base_url: row.store_base_url,
    marketplace_id: row.marketplace_id,
    seller_id: row.seller_id,
    sync_inventory: row.sync_inventory,
    sync_catalog: row.sync_catalog,
    interval_minutes: row.interval_minutes,
    last_synced_at: row.last_synced_at,
    last_error: row.last_error,
  }
}

export function verifyCronSecret(req: Request): boolean {
  const expected = Deno.env.get('NOTIFICATION_CRON_SECRET') ?? ''
  if (!expected) return false
  const got = req.headers.get('x-cron-secret') ?? ''
  return got === expected
}

export function encryptFields(cipher: CatalogCiphertext, prefix: string) {
  return {
    [`${prefix}_ciphertext`]: cipher.ciphertext,
    [`${prefix}_iv`]: cipher.iv,
    [`${prefix}_tag`]: cipher.tag,
  }
}

export function amazonLwaEndpoint() {
  return Deno.env.get('AMAZON_LWA_TOKEN_URL') || 'https://api.amazon.com/auth/o2/token'
}

export function amazonSpApiEndpoint(region?: string | null) {
  const map: Record<string, string> = {
    na: 'https://sellingpartnerapi-na.amazon.com',
    eu: 'https://sellingpartnerapi-eu.amazon.com',
    fe: 'https://sellingpartnerapi-fe.amazon.com',
  }
  const key = (region || 'eu').toLowerCase()
  return map[key] || map.eu
}

export function flipkartApiBase() {
  return Deno.env.get('FLIPKART_API_BASE') || 'https://api.flipkart.net'
}
