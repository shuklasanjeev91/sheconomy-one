import {
  mapAmazonListing,
  mapBigCommerceProduct,
  mapEtsyListing,
  mapFlipkartListing,
  mapGenericProduct,
  mapMagentoProduct,
  mapShopifyProduct,
  mapWooProduct,
  type CatalogProductDto,
} from './catalog-mappers.ts'
import {
  amazonLwaEndpoint,
  amazonSpApiEndpoint,
  decryptAccessToken,
  decryptRefreshToken,
  decryptWooCredentials,
  flipkartApiBase,
  shopifyApiVersion,
  type CatalogConnectionRow,
} from './catalog-sync.ts'

export async function fetchCatalogProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  switch (connection.provider) {
    case 'shopify':
      return fetchShopifyProducts(connection)
    case 'woocommerce':
      return fetchWooProducts(connection)
    case 'magento':
      return fetchMagentoProducts(connection)
    case 'amazon':
      return fetchAmazonListings(connection)
    case 'flipkart':
      return fetchFlipkartListings(connection)
    case 'bigcommerce':
      return fetchBigCommerceProducts(connection)
    case 'etsy':
      return fetchEtsyListings(connection)
    case 'custom_api':
      return fetchCustomApiProducts(connection)
    default:
      throw new Error(`Unsupported provider: ${connection.provider}`)
  }
}

export async function fetchShopifyProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const token = await decryptAccessToken(connection)
  if (!token) throw new Error('Shopify access token missing')
  const domain = connection.store_domain
  if (!domain) throw new Error('Shopify store domain missing')

  const products: CatalogProductDto[] = []
  let pageInfo: string | null = null
  const version = shopifyApiVersion()

  for (let page = 0; page < 50; page++) {
    const url = new URL(`https://${domain}/admin/api/${version}/products.json`)
    url.searchParams.set('limit', '50')
    if (pageInfo) url.searchParams.set('page_info', pageInfo)

    const response = await fetch(url, {
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json',
      },
    })
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Shopify products fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    for (const product of payload.products ?? []) {
      products.push(await mapShopifyProduct(product))
    }

    const link = response.headers.get('link') || response.headers.get('Link') || ''
    const next = link.match(/<([^>]+)>;\s*rel="next"/)
    if (!next) break
    const nextUrl = new URL(next[1])
    pageInfo = nextUrl.searchParams.get('page_info')
    if (!pageInfo) break
  }

  return products
}

export async function fetchShopifyProductById(
  connection: CatalogConnectionRow,
  productId: string,
): Promise<CatalogProductDto | null> {
  const token = await decryptAccessToken(connection)
  if (!token) throw new Error('Shopify access token missing')
  const domain = connection.store_domain
  if (!domain) throw new Error('Shopify store domain missing')
  const version = shopifyApiVersion()
  const response = await fetch(
    `https://${domain}/admin/api/${version}/products/${productId}.json`,
    {
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json',
      },
    },
  )
  if (response.status === 404) return null
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Shopify product fetch failed (${response.status}): ${text.slice(0, 300)}`)
  }
  const payload = await response.json()
  if (!payload.product) return null
  return mapShopifyProduct(payload.product)
}

async function wooFetch(baseUrl: string, key: string, secret: string, path: string) {
  const url = new URL(`${baseUrl.replace(/\/$/, '')}${path}`)
  url.searchParams.set('consumer_key', key)
  url.searchParams.set('consumer_secret', secret)
  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`WooCommerce request failed (${response.status}): ${text.slice(0, 300)}`)
  }
  return response.json()
}

export async function validateWooCredentials(baseUrl: string, key: string, secret: string) {
  await wooFetch(baseUrl, key, secret, '/wp-json/wc/v3/products?per_page=1')
}

export async function fetchWooProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const creds = await decryptWooCredentials(connection)
  if (!creds) throw new Error('WooCommerce credentials missing')
  const baseUrl = connection.store_base_url
  if (!baseUrl) throw new Error('WooCommerce store URL missing')

  const products: CatalogProductDto[] = []
  for (let page = 1; page <= 50; page++) {
    const batch = await wooFetch(
      baseUrl,
      creds.key,
      creds.secret,
      `/wp-json/wc/v3/products?per_page=50&page=${page}&status=any`,
    )
    if (!Array.isArray(batch) || batch.length === 0) break

    for (const product of batch) {
      let expanded = product
      if (product.type === 'variable' && Array.isArray(product.variations) && product.variations.length) {
        const variations = await wooFetch(
          baseUrl,
          creds.key,
          creds.secret,
          `/wp-json/wc/v3/products/${product.id}/variations?per_page=100`,
        )
        expanded = { ...product, _variations: variations }
      }
      products.push(await mapWooProduct(expanded))
    }

    if (batch.length < 50) break
  }

  return products
}

export async function registerShopifyWebhooks(
  connection: CatalogConnectionRow,
  callbackUrl: string,
) {
  const token = await decryptAccessToken(connection)
  if (!token || !connection.store_domain) return
  const version = shopifyApiVersion()
  const topics = [
    'products/create',
    'products/update',
    'products/delete',
    'inventory_levels/update',
  ]
  for (const topic of topics) {
    await fetch(`https://${connection.store_domain}/admin/api/${version}/webhooks.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        webhook: {
          topic,
          address: callbackUrl,
          format: 'json',
        },
      }),
    }).catch(() => null)
  }
}

export async function validateMagentoCredentials(baseUrl: string, token: string, storeCode?: string) {
  const code = storeCode?.trim() || 'default'
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/rest/${encodeURIComponent(code)}/V1/products?searchCriteria[pageSize]=1`,
    { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
  )
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Magento validation failed (${response.status}): ${text.slice(0, 300)}`)
  }
}

export async function fetchMagentoProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const token = await decryptAccessToken(connection)
  if (!token) throw new Error('Magento access token missing')
  const baseUrl = connection.store_base_url
  if (!baseUrl) throw new Error('Magento store URL missing')
  const storeCode = connection.api_path?.trim() || 'default'
  const mediaBase = baseUrl.replace(/\/$/, '')

  const products: CatalogProductDto[] = []
  let currentPage = 1
  for (; currentPage <= 50; currentPage++) {
    const url =
      `${mediaBase}/rest/${encodeURIComponent(storeCode)}/V1/products` +
      `?searchCriteria[pageSize]=50&searchCriteria[currentPage]=${currentPage}`
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    })
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Magento products fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    const items = Array.isArray(payload.items) ? payload.items : []
    if (!items.length) break
    for (const item of items) {
      products.push(
        await mapMagentoProduct({
          ...item,
          extension_attributes: {
            ...(item.extension_attributes || {}),
            media_base_url: mediaBase,
          },
        }),
      )
    }
    if (items.length < 50) break
  }
  return products
}

async function amazonAccessToken(connection: CatalogConnectionRow): Promise<string> {
  const refresh = await decryptRefreshToken(connection)
  const clientId = (await decryptWooCredentials(connection))?.key // reuse consumer_key fields for LWA client id/secret
  const clientSecret = (await decryptWooCredentials(connection))?.secret
  if (!refresh || !clientId || !clientSecret) {
    throw new Error('Amazon LWA client id, client secret, and refresh token are required')
  }
  const response = await fetch(amazonLwaEndpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refresh,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  })
  const payload = await response.json()
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'Amazon LWA token failed')
  }
  return payload.access_token as string
}

export async function validateAmazonCredentials(connectionLike: {
  refreshToken: string
  clientId: string
  clientSecret: string
}) {
  const response = await fetch(amazonLwaEndpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: connectionLike.refreshToken,
      client_id: connectionLike.clientId,
      client_secret: connectionLike.clientSecret,
    }),
  })
  const payload = await response.json()
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'Amazon credentials invalid')
  }
}

export async function fetchAmazonListings(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const accessToken = await amazonAccessToken(connection)
  const sellerId = connection.seller_id
  const marketplaceId = connection.marketplace_id
  if (!sellerId || !marketplaceId) {
    throw new Error('Amazon seller id and marketplace id are required')
  }
  const region = String(connection.extra_config?.region || 'eu')
  const endpoint = amazonSpApiEndpoint(region)
  const products: CatalogProductDto[] = []
  let pageToken: string | null = null

  for (let page = 0; page < 40; page++) {
    const url = new URL(`${endpoint}/listings/2021-08-01/items/${encodeURIComponent(sellerId)}`)
    url.searchParams.set('marketplaceIds', marketplaceId)
    url.searchParams.set('includedData', 'summaries,attributes,offers,fulfillmentAvailability')
    url.searchParams.set('pageSize', '20')
    if (pageToken) url.searchParams.set('pageToken', pageToken)

    const response = await fetch(url, {
      headers: {
        'x-amz-access-token': accessToken,
        Accept: 'application/json',
      },
    })
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Amazon listings fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    const items = Array.isArray(payload.items) ? payload.items : []
    for (const item of items) {
      products.push(await mapAmazonListing(item))
    }
    pageToken = payload.pagination?.nextToken || payload.nextToken || null
    if (!pageToken || !items.length) break
  }

  return products
}

export async function validateFlipkartCredentials(token: string) {
  const response = await fetch(`${flipkartApiBase()}/sellers/listings/v3?limit=1`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  })
  // Some Flipkart sandboxes return 404 for empty catalogs — treat 401/403 as invalid.
  if (response.status === 401 || response.status === 403) {
    const text = await response.text()
    throw new Error(`Flipkart credentials invalid (${response.status}): ${text.slice(0, 200)}`)
  }
}

export async function fetchFlipkartListings(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const token = await decryptAccessToken(connection)
  if (!token) throw new Error('Flipkart access token missing')
  const products: CatalogProductDto[] = []
  let page = 1
  for (; page <= 40; page++) {
    const response = await fetch(
      `${flipkartApiBase()}/sellers/listings/v3?limit=50&page_number=${page}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ...(connection.seller_id ? { 'X-Seller-Id': connection.seller_id } : {}),
        },
      },
    )
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Flipkart listings fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    const listings =
      payload.available_listings ||
      payload.listings ||
      payload.data ||
      (Array.isArray(payload) ? payload : [])
    if (!Array.isArray(listings) || !listings.length) break
    for (const item of listings) {
      products.push(await mapFlipkartListing(item))
    }
    if (listings.length < 50) break
  }
  return products
}

export async function validateBigCommerceCredentials(storeHash: string, token: string) {
  const response = await fetch(
    `https://api.bigcommerce.com/stores/${encodeURIComponent(storeHash)}/v3/catalog/products?limit=1`,
    {
      headers: {
        'X-Auth-Token': token,
        Accept: 'application/json',
      },
    },
  )
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`BigCommerce validation failed (${response.status}): ${text.slice(0, 300)}`)
  }
}

export async function fetchBigCommerceProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const token = await decryptAccessToken(connection)
  const storeHash = connection.seller_id
  if (!token || !storeHash) throw new Error('BigCommerce store hash and access token are required')

  const products: CatalogProductDto[] = []
  let page = 1
  for (; page <= 50; page++) {
    const response = await fetch(
      `https://api.bigcommerce.com/stores/${encodeURIComponent(storeHash)}/v3/catalog/products?limit=50&page=${page}&include=images,variants`,
      {
        headers: {
          'X-Auth-Token': token,
          Accept: 'application/json',
        },
      },
    )
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`BigCommerce products fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    const batch = Array.isArray(payload.data) ? payload.data : []
    if (!batch.length) break
    for (const item of batch) {
      products.push(await mapBigCommerceProduct(item))
    }
    if (batch.length < 50) break
  }
  return products
}

export async function validateEtsyCredentials(apiKey: string, token: string, shopId: string) {
  const response = await fetch(
    `https://openapi.etsy.com/v3/application/shops/${encodeURIComponent(shopId)}/listings/active?limit=1`,
    {
      headers: {
        'x-api-key': apiKey,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    },
  )
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Etsy validation failed (${response.status}): ${text.slice(0, 300)}`)
  }
}

export async function fetchEtsyListings(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const token = await decryptAccessToken(connection)
  const apiKey = (await decryptWooCredentials(connection))?.key
  const shopId = connection.seller_id
  if (!token || !apiKey || !shopId) {
    throw new Error('Etsy API key, access token, and shop id are required')
  }

  const products: CatalogProductDto[] = []
  let offset = 0
  for (let page = 0; page < 40; page++) {
    const response = await fetch(
      `https://openapi.etsy.com/v3/application/shops/${encodeURIComponent(shopId)}/listings/active?limit=50&offset=${offset}&includes=Images,Inventory`,
      {
        headers: {
          'x-api-key': apiKey,
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      },
    )
    if (!response.ok) {
      const text = await response.text()
      throw new Error(`Etsy listings fetch failed (${response.status}): ${text.slice(0, 300)}`)
    }
    const payload = await response.json()
    const batch = Array.isArray(payload.results) ? payload.results : []
    if (!batch.length) break
    for (const item of batch) {
      products.push(await mapEtsyListing(item))
    }
    offset += batch.length
    if (batch.length < 50) break
  }
  return products
}

export async function validateCustomApiFeed(feedUrl: string, token?: string) {
  const response = await fetch(feedUrl, {
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Custom feed failed (${response.status}): ${text.slice(0, 300)}`)
  }
  const payload = await response.json()
  const list = Array.isArray(payload)
    ? payload
    : payload.products || payload.items || payload.data || []
  if (!Array.isArray(list)) throw new Error('Custom feed must return a JSON array or { products: [] }')
}

export async function fetchCustomApiProducts(
  connection: CatalogConnectionRow,
): Promise<CatalogProductDto[]> {
  const feedUrl = connection.store_base_url || connection.api_path
  if (!feedUrl) throw new Error('Custom API feed URL is required')
  const token = await decryptAccessToken(connection)
  const response = await fetch(feedUrl, {
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Custom feed fetch failed (${response.status}): ${text.slice(0, 300)}`)
  }
  const payload = await response.json()
  const list = Array.isArray(payload)
    ? payload
    : payload.products || payload.items || payload.data || []
  if (!Array.isArray(list)) throw new Error('Custom feed must return products as a JSON array')
  const products: CatalogProductDto[] = []
  for (const item of list.slice(0, 2000)) {
    if (item && typeof item === 'object') {
      products.push(await mapGenericProduct(item as Record<string, unknown>))
    }
  }
  return products
}
