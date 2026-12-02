import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import type { CatalogProductDto } from './catalog-mappers.ts'
import { slugifyTitle } from './catalog-mappers.ts'
import type { CatalogConnectionRow, CatalogProvider } from './catalog-sync.ts'

export type UpsertCounts = {
  created: number
  updated: number
  skipped: number
  errors: number
  seen: number
}

export function emptyCounts(): UpsertCounts {
  return { created: 0, updated: 0, skipped: 0, errors: 0, seen: 0 }
}

type ExternalItemRow = {
  id: string
  listing_id: string | null
  variation_id: string | null
  external_product_id: string
  external_variant_id: string | null
  external_hash: string | null
}

async function uniqueSlug(admin: SupabaseClient, shopId: string, title: string, externalId: string) {
  const base = `${slugifyTitle(title)}-${externalId}`.slice(0, 80)
  let candidate = base
  for (let i = 0; i < 5; i++) {
    const { data } = await admin
      .from('listings')
      .select('id')
      .eq('shop_id', shopId)
      .eq('slug', candidate)
      .maybeSingle()
    if (!data) return candidate
    candidate = `${base}-${i + 2}`.slice(0, 80)
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`
}

async function loadProductMap(
  admin: SupabaseClient,
  connectionId: string,
  externalProductId: string,
): Promise<ExternalItemRow[]> {
  const { data } = await admin
    .from('shop_catalog_external_items')
    .select('id, listing_id, variation_id, external_product_id, external_variant_id, external_hash')
    .eq('connection_id', connectionId)
    .eq('external_product_id', externalProductId)
  return (data as ExternalItemRow[] | null) ?? []
}

async function upsertMapRow(
  admin: SupabaseClient,
  params: {
    connectionId: string
    shopId: string
    provider: CatalogProvider
    externalProductId: string
    externalVariantId: string | null
    listingId: string
    variationId: string | null
    hash: string
    remoteStatus: 'active' | 'inactive' | 'deleted'
  },
) {
  const query = admin
    .from('shop_catalog_external_items')
    .select('id')
    .eq('connection_id', params.connectionId)
    .eq('external_product_id', params.externalProductId)

  const { data: existing } = params.externalVariantId
    ? await query.eq('external_variant_id', params.externalVariantId).maybeSingle()
    : await query.is('external_variant_id', null).maybeSingle()

  const payload = {
    connection_id: params.connectionId,
    shop_id: params.shopId,
    provider: params.provider,
    external_product_id: params.externalProductId,
    external_variant_id: params.externalVariantId,
    listing_id: params.listingId,
    variation_id: params.variationId,
    external_hash: params.hash,
    remote_status: params.remoteStatus,
    last_synced_at: new Date().toISOString(),
  }

  if (existing?.id) {
    await admin.from('shop_catalog_external_items').update(payload).eq('id', existing.id)
  } else {
    await admin.from('shop_catalog_external_items').insert(payload)
  }
}

async function replaceImages(
  admin: SupabaseClient,
  listingId: string,
  imageUrls: string[],
) {
  await admin.from('listing_images').delete().eq('listing_id', listingId)
  if (!imageUrls.length) return
  const rows = imageUrls.map((url, index) => ({
    listing_id: listingId,
    image_url: url,
    is_primary: index === 0,
    display_order: index,
  }))
  await admin.from('listing_images').insert(rows)
}

async function replaceVariations(
  admin: SupabaseClient,
  listingId: string,
  product: CatalogProductDto,
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  await admin.from('listing_variations').delete().eq('listing_id', listingId)
  if (!product.variants.length) return map

  const rows = product.variants.map((variant, index) => ({
    listing_id: listingId,
    variation_name: variant.name,
    variation_value: variant.value,
    price: variant.price,
    stock: variant.stock,
    sku: variant.sku,
    is_available: true,
    display_order: index,
    variation_metadata: {},
  }))
  const { data } = await admin.from('listing_variations').insert(rows).select('id, sku, variation_value')
  for (const row of data ?? []) {
    const match = product.variants.find(
      (variant) =>
        variant.value === row.variation_value ||
        (variant.sku && variant.sku === row.sku),
    )
    if (match) map.set(match.externalVariantId, row.id)
  }
  // Fallback by index if sku/value matching failed
  if (map.size < product.variants.length && data?.length === product.variants.length) {
    product.variants.forEach((variant, index) => {
      if (!map.has(variant.externalVariantId) && data[index]) {
        map.set(variant.externalVariantId, data[index].id)
      }
    })
  }
  return map
}

export async function upsertCatalogProduct(
  admin: SupabaseClient,
  connection: CatalogConnectionRow,
  product: CatalogProductDto,
  mode: 'full' | 'inventory',
): Promise<'created' | 'updated' | 'skipped'> {
  const existing = await loadProductMap(admin, connection.id, product.externalProductId)
  const productRow = existing.find((row) => row.external_variant_id == null) ?? existing[0]
  const listingId = productRow?.listing_id ?? null

  if (listingId && productRow?.external_hash === product.hash && mode === 'full') {
    return 'skipped'
  }

  const remoteStatus = product.status === 'active' ? 'active' : 'inactive'
  const isActive = product.status === 'active'

  if (!listingId) {
    if (mode === 'inventory') return 'skipped'
    const slug = await uniqueSlug(admin, connection.shop_id, product.title, product.externalProductId)
    const { data: listing, error } = await admin
      .from('listings')
      .insert({
        shop_id: connection.shop_id,
        title: product.title,
        description: product.description || null,
        price: product.price,
        quantity: product.stock,
        stock: product.stock,
        sku: product.sku,
        slug,
        listing_type: 'physical',
        listing_status: isActive ? 'active' : 'draft',
        is_active: isActive,
        published_at: isActive ? new Date().toISOString() : null,
        listing_metadata: {
          catalog_sync: {
            provider: connection.provider,
            external_product_id: product.externalProductId,
          },
        },
        product_info: {},
      })
      .select('id')
      .single()

    if (error || !listing) throw new Error(error?.message || 'Failed to create listing')

    const variationMap = connection.sync_catalog
      ? await replaceVariations(admin, listing.id, product)
      : new Map<string, string>()
    if (connection.sync_catalog) {
      await replaceImages(admin, listing.id, product.imageUrls)
    }

    await upsertMapRow(admin, {
      connectionId: connection.id,
      shopId: connection.shop_id,
      provider: connection.provider,
      externalProductId: product.externalProductId,
      externalVariantId: null,
      listingId: listing.id,
      variationId: null,
      hash: product.hash,
      remoteStatus,
    })

    for (const variant of product.variants) {
      await upsertMapRow(admin, {
        connectionId: connection.id,
        shopId: connection.shop_id,
        provider: connection.provider,
        externalProductId: product.externalProductId,
        externalVariantId: variant.externalVariantId,
        listingId: listing.id,
        variationId: variationMap.get(variant.externalVariantId) ?? null,
        hash: product.hash,
        remoteStatus,
      })
    }

    return 'created'
  }

  // Update existing
  const listingUpdate: Record<string, unknown> = {
    quantity: product.stock,
    stock: product.stock,
    updated_at: new Date().toISOString(),
  }

  if (mode === 'full' && connection.sync_catalog) {
    listingUpdate.title = product.title
    listingUpdate.description = product.description || null
    listingUpdate.price = product.price
    listingUpdate.sku = product.sku
    listingUpdate.listing_status = isActive ? 'active' : 'draft'
    listingUpdate.is_active = isActive
  }

  await admin.from('listings').update(listingUpdate).eq('id', listingId)

  let variationMap = new Map<string, string>()
  if (mode === 'full' && connection.sync_catalog) {
    variationMap = await replaceVariations(admin, listingId, product)
    await replaceImages(admin, listingId, product.imageUrls)
  } else if (connection.sync_inventory && product.variants.length) {
    for (const variant of product.variants) {
      const mapped = existing.find((row) => row.external_variant_id === variant.externalVariantId)
      if (mapped?.variation_id) {
        await admin
          .from('listing_variations')
          .update({ stock: variant.stock, price: variant.price })
          .eq('id', mapped.variation_id)
        variationMap.set(variant.externalVariantId, mapped.variation_id)
      }
    }
  }

  await upsertMapRow(admin, {
    connectionId: connection.id,
    shopId: connection.shop_id,
    provider: connection.provider,
    externalProductId: product.externalProductId,
    externalVariantId: null,
    listingId,
    variationId: null,
    hash: product.hash,
    remoteStatus,
  })

  for (const variant of product.variants) {
    await upsertMapRow(admin, {
      connectionId: connection.id,
      shopId: connection.shop_id,
      provider: connection.provider,
      externalProductId: product.externalProductId,
      externalVariantId: variant.externalVariantId,
      listingId,
      variationId: variationMap.get(variant.externalVariantId) ??
        existing.find((row) => row.external_variant_id === variant.externalVariantId)?.variation_id ??
        null,
      hash: product.hash,
      remoteStatus,
    })
  }

  return 'updated'
}

export async function markExternalProductDeleted(
  admin: SupabaseClient,
  connection: CatalogConnectionRow,
  externalProductId: string,
) {
  const existing = await loadProductMap(admin, connection.id, externalProductId)
  const listingIds = [...new Set(existing.map((row) => row.listing_id).filter(Boolean))] as string[]
  for (const listingId of listingIds) {
    await admin
      .from('listings')
      .update({
        quantity: 0,
        stock: 0,
        is_active: false,
        listing_status: 'draft',
        updated_at: new Date().toISOString(),
      })
      .eq('id', listingId)
  }
  await admin
    .from('shop_catalog_external_items')
    .update({
      remote_status: 'deleted',
      last_synced_at: new Date().toISOString(),
    })
    .eq('connection_id', connection.id)
    .eq('external_product_id', externalProductId)
}

export async function applyInventoryLevel(
  admin: SupabaseClient,
  connection: CatalogConnectionRow,
  externalVariantId: string,
  available: number,
) {
  const { data } = await admin
    .from('shop_catalog_external_items')
    .select('listing_id, variation_id, external_product_id')
    .eq('connection_id', connection.id)
    .eq('external_variant_id', externalVariantId)
    .maybeSingle()

  if (!data?.listing_id) return false

  const stock = Math.max(0, Math.floor(available))
  if (data.variation_id) {
    await admin.from('listing_variations').update({ stock }).eq('id', data.variation_id)
  }

  // Recompute listing stock from variants if any remain mapped
  const { data: siblings } = await admin
    .from('shop_catalog_external_items')
    .select('variation_id')
    .eq('connection_id', connection.id)
    .eq('external_product_id', data.external_product_id)
    .not('variation_id', 'is', null)

  if (siblings?.length) {
    const variationIds = siblings.map((row) => row.variation_id).filter(Boolean) as string[]
    const { data: variations } = await admin
      .from('listing_variations')
      .select('stock')
      .in('id', variationIds)
    const total = (variations ?? []).reduce((sum, row) => sum + (row.stock ?? 0), 0)
    await admin
      .from('listings')
      .update({ quantity: total, stock: total, updated_at: new Date().toISOString() })
      .eq('id', data.listing_id)
  } else {
    await admin
      .from('listings')
      .update({ quantity: stock, stock, updated_at: new Date().toISOString() })
      .eq('id', data.listing_id)
  }

  return true
}
