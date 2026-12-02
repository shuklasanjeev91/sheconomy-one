import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { mapShopifyProduct } from '../_shared/catalog-mappers.ts'
import {
  applyInventoryLevel,
  markExternalProductDeleted,
  upsertCatalogProduct,
} from '../_shared/catalog-upsert.ts'
import {
  catalogCorsHeaders,
  json,
  normalizeShopifyDomain,
  serviceClient,
  shopifyAppCredentials,
} from '../_shared/catalog-sync.ts'

async function hmacSha256Base64(secret: string, body: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  let binary = ''
  for (const byte of new Uint8Array(signature)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: catalogCorsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const rawBody = await req.text()
    const hmacHeader = req.headers.get('x-shopify-hmac-sha256') || ''
    const topic = req.headers.get('x-shopify-topic') || ''
    const shopDomain = normalizeShopifyDomain(req.headers.get('x-shopify-shop-domain') || '')
    if (!shopDomain) return json({ error: 'Missing shop domain' }, 400)

    const { apiSecret } = shopifyAppCredentials()
    const digest = await hmacSha256Base64(apiSecret, rawBody)
    if (digest !== hmacHeader) return json({ error: 'Invalid HMAC' }, 401)

    const admin = serviceClient()
    const { data: connection } = await admin
      .from('shop_catalog_connections')
      .select('*')
      .eq('provider', 'shopify')
      .eq('store_domain', shopDomain)
      .eq('status', 'active')
      .maybeSingle()

    if (!connection) return json({ ok: true, skipped: 'no_connection' })
    if (!connection.sync_inventory && !connection.sync_catalog) {
      return json({ ok: true, skipped: 'sync_disabled' })
    }

    const payload = rawBody ? JSON.parse(rawBody) : {}

    if (topic === 'products/delete') {
      const productId = String(payload.id ?? '')
      if (productId) await markExternalProductDeleted(admin, connection, productId)
      return json({ ok: true })
    }

    if (topic === 'inventory_levels/update') {
      if (!connection.sync_inventory) return json({ ok: true, skipped: 'inventory_disabled' })
      const inventoryItemId = String(payload.inventory_item_id ?? '')
      const available = Number(payload.available ?? 0)
      // Shopify inventory webhook gives inventory_item_id, not variant id.
      // Look up variant via Admin API mapping stored on external items is incomplete;
      // fall back to matching metadata if present, else ignore gracefully.
      const variantId = payload.variant_id ? String(payload.variant_id) : null
      if (variantId) {
        await applyInventoryLevel(admin, connection, variantId, available)
      } else if (inventoryItemId) {
        // Best-effort: store inventory item id lookups are not in v1 map; skip.
      }
      return json({ ok: true })
    }

    if (topic.startsWith('products/')) {
      if (!connection.sync_catalog && !connection.sync_inventory) {
        return json({ ok: true, skipped: 'disabled' })
      }
      const product = await mapShopifyProduct(payload)
      const mode = connection.sync_catalog ? 'full' : 'inventory'
      await upsertCatalogProduct(admin, connection, product, mode)
      await admin
        .from('shop_catalog_connections')
        .update({ last_synced_at: new Date().toISOString(), last_error: null })
        .eq('id', connection.id)
      return json({ ok: true })
    }

    return json({ ok: true, skipped: 'unhandled_topic' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Webhook failed'
    return json({ error: message }, 500)
  }
})
