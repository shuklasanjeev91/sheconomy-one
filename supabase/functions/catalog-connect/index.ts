import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { encryptCatalogSecret } from '../_shared/catalog-crypto.ts'
import {
  validateAmazonCredentials,
  validateBigCommerceCredentials,
  validateCustomApiFeed,
  validateEtsyCredentials,
  validateFlipkartCredentials,
  validateMagentoCredentials,
  validateWooCredentials,
} from '../_shared/catalog-providers.ts'
import { runCatalogSync } from '../_shared/catalog-run.ts'
import {
  assertShopOwner,
  authenticatedUser,
  catalogCorsHeaders,
  encryptFields,
  json,
  normalizeWooBaseUrl,
  parseCatalogProvider,
  publicConnectionView,
  serviceClient,
  type CatalogProvider,
} from '../_shared/catalog-sync.ts'

function str(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: catalogCorsHeaders })
  const user = await authenticatedUser(req)
  if (!user) return json({ error: 'Unauthorized' }, 401)

  try {
    const body = await req.json().catch(() => ({}))
    const provider = parseCatalogProvider(body.provider)
    const shopId = str(body.shopId)
    if (!shopId) return json({ error: 'shopId is required' }, 400)
    if (!provider || provider === 'shopify') {
      return json({
        error: 'Use catalog-oauth-start for Shopify. This endpoint connects WooCommerce, Magento, Amazon, Flipkart, BigCommerce, Etsy, and custom feeds.',
      }, 400)
    }

    const admin = serviceClient()
    if (!(await assertShopOwner(admin, shopId, user.id))) {
      return json({ error: 'You do not own this shop' }, 403)
    }

    const payload = await buildConnectionPayload(provider, body, user.id, shopId)
    const { data: connection, error } = await admin
      .from('shop_catalog_connections')
      .upsert(payload, { onConflict: 'shop_id,provider' })
      .select('*')
      .single()

    if (error || !connection) throw new Error(error?.message || 'Could not save connection')

    let syncError: string | null = null
    try {
      await runCatalogSync(admin, connection, { trigger: 'connect', mode: 'full' })
    } catch (err) {
      syncError = err instanceof Error ? err.message : 'Initial sync failed'
    }

    const { data: fresh } = await admin
      .from('shop_catalog_connections')
      .select('*')
      .eq('id', connection.id)
      .single()

    return json({
      connection: publicConnectionView(fresh ?? connection),
      syncError,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not connect store'
    return json({ error: message }, 400)
  }
})

async function buildConnectionPayload(
  provider: CatalogProvider,
  body: Record<string, unknown>,
  userId: string,
  shopId: string,
) {
  const base = {
    shop_id: shopId,
    provider,
    status: 'active',
    sync_inventory: true,
    sync_catalog: true,
    created_by: userId,
    last_error: null,
    updated_at: new Date().toISOString(),
  }

  if (provider === 'woocommerce') {
    const baseUrl = normalizeWooBaseUrl(str(body.storeUrl))
    const consumerKey = str(body.consumerKey)
    const consumerSecret = str(body.consumerSecret)
    if (!baseUrl) throw new Error('Enter a valid WooCommerce store URL')
    if (!consumerKey || !consumerSecret) throw new Error('Consumer key and secret are required')
    await validateWooCredentials(baseUrl, consumerKey, consumerSecret)
    const keyCipher = await encryptCatalogSecret(consumerKey)
    const secretCipher = await encryptCatalogSecret(consumerSecret)
    return {
      ...base,
      store_domain: new URL(baseUrl).host,
      store_base_url: baseUrl,
      ...encryptFields(keyCipher, 'consumer_key'),
      ...encryptFields(secretCipher, 'consumer_secret'),
      scopes: ['read_products'],
    }
  }

  if (provider === 'magento') {
    const baseUrl = normalizeWooBaseUrl(str(body.storeUrl))
    const accessToken = str(body.accessToken)
    const storeCode = str(body.storeCode) || 'default'
    if (!baseUrl) throw new Error('Enter a valid Magento store URL')
    if (!accessToken) throw new Error('Magento access token is required')
    await validateMagentoCredentials(baseUrl, accessToken, storeCode)
    const tokenCipher = await encryptCatalogSecret(accessToken)
    return {
      ...base,
      store_domain: new URL(baseUrl).host,
      store_base_url: baseUrl,
      api_path: storeCode,
      ...encryptFields(tokenCipher, 'access_token'),
      scopes: ['catalog'],
    }
  }

  if (provider === 'amazon') {
    const clientId = str(body.clientId)
    const clientSecret = str(body.clientSecret)
    const refreshToken = str(body.refreshToken)
    const sellerId = str(body.sellerId)
    const marketplaceId = str(body.marketplaceId) || 'A21TJRUUN4KGV'
    const region = str(body.region) || 'eu'
    if (!clientId || !clientSecret || !refreshToken) {
      throw new Error('Amazon LWA client id, client secret, and refresh token are required')
    }
    if (!sellerId) throw new Error('Amazon seller id is required')
    await validateAmazonCredentials({ clientId, clientSecret, refreshToken })
    const keyCipher = await encryptCatalogSecret(clientId)
    const secretCipher = await encryptCatalogSecret(clientSecret)
    const refreshCipher = await encryptCatalogSecret(refreshToken)
    return {
      ...base,
      store_domain: 'amazon',
      store_base_url: `https://sellercentral.amazon.in`,
      seller_id: sellerId,
      marketplace_id: marketplaceId,
      extra_config: { region },
      ...encryptFields(keyCipher, 'consumer_key'),
      ...encryptFields(secretCipher, 'consumer_secret'),
      ...encryptFields(refreshCipher, 'refresh_token'),
      scopes: ['sellingpartnerapi'],
    }
  }

  if (provider === 'flipkart') {
    const accessToken = str(body.accessToken)
    const sellerId = str(body.sellerId)
    if (!accessToken) throw new Error('Flipkart access token is required')
    await validateFlipkartCredentials(accessToken)
    const tokenCipher = await encryptCatalogSecret(accessToken)
    return {
      ...base,
      store_domain: 'flipkart',
      store_base_url: 'https://seller.flipkart.com',
      seller_id: sellerId || null,
      ...encryptFields(tokenCipher, 'access_token'),
      scopes: ['listings'],
    }
  }

  if (provider === 'bigcommerce') {
    const storeHash = str(body.storeHash)
    const accessToken = str(body.accessToken)
    if (!storeHash || !accessToken) throw new Error('BigCommerce store hash and access token are required')
    await validateBigCommerceCredentials(storeHash, accessToken)
    const tokenCipher = await encryptCatalogSecret(accessToken)
    return {
      ...base,
      store_domain: `${storeHash}.mybigcommerce.com`,
      store_base_url: `https://store-${storeHash}.mybigcommerce.com`,
      seller_id: storeHash,
      ...encryptFields(tokenCipher, 'access_token'),
      scopes: ['store_v2_products_read_only'],
    }
  }

  if (provider === 'etsy') {
    const apiKey = str(body.apiKey)
    const accessToken = str(body.accessToken)
    const etsyShopId = str(body.etsyShopId) || str(body.externalShopId)
    if (!apiKey || !accessToken || !etsyShopId) {
      throw new Error('Etsy API key, access token, and shop id are required')
    }
    await validateEtsyCredentials(apiKey, accessToken, etsyShopId)
    const keyCipher = await encryptCatalogSecret(apiKey)
    const tokenCipher = await encryptCatalogSecret(accessToken)
    return {
      ...base,
      store_domain: 'etsy.com',
      store_base_url: `https://www.etsy.com/shop/${etsyShopId}`,
      seller_id: etsyShopId,
      ...encryptFields(keyCipher, 'consumer_key'),
      ...encryptFields(tokenCipher, 'access_token'),
      scopes: ['listings_r'],
    }
  }

  if (provider === 'custom_api') {
    const feedUrl = str(body.feedUrl)
    const accessToken = str(body.accessToken)
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl)) {
      throw new Error('Enter a valid HTTPS JSON product feed URL')
    }
    await validateCustomApiFeed(feedUrl, accessToken || undefined)
    const tokenCipher = accessToken ? await encryptCatalogSecret(accessToken) : null
    return {
      ...base,
      store_domain: new URL(feedUrl).host,
      store_base_url: feedUrl,
      api_path: feedUrl,
      ...(tokenCipher ? encryptFields(tokenCipher, 'access_token') : {}),
      scopes: ['feed'],
    }
  }

  throw new Error(`Unsupported provider: ${provider}`)
}
