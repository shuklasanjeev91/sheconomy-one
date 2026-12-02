import { sha256Hex } from './catalog-crypto.ts'

export type CatalogVariantDto = {
  externalVariantId: string
  name: string
  value: string
  price: number
  stock: number
  sku: string | null
}

export type CatalogProductDto = {
  externalProductId: string
  title: string
  description: string
  price: number
  stock: number
  sku: string | null
  status: 'active' | 'inactive'
  imageUrls: string[]
  variants: CatalogVariantDto[]
  hash: string
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function toNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : fallback
}

function httpsUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!trimmed.startsWith('https://')) return null
  return trimmed
}

export async function hashProductPayload(payload: unknown): Promise<string> {
  return sha256Hex(JSON.stringify(payload))
}

type ShopifyVariant = {
  id: number | string
  title?: string
  price?: string | number
  sku?: string | null
  inventory_quantity?: number | null
  option1?: string | null
  option2?: string | null
  option3?: string | null
}

type ShopifyProduct = {
  id: number | string
  title?: string
  body_html?: string | null
  status?: string
  variants?: ShopifyVariant[]
  images?: Array<{ src?: string }>
  image?: { src?: string } | null
}

export async function mapShopifyProduct(product: ShopifyProduct): Promise<CatalogProductDto> {
  const variants = Array.isArray(product.variants) ? product.variants : []
  const images: string[] = []
  for (const image of product.images ?? []) {
    const url = httpsUrl(image?.src)
    if (url) images.push(url)
  }
  if (!images.length) {
    const url = httpsUrl(product.image?.src)
    if (url) images.push(url)
  }

  const mappedVariants: CatalogVariantDto[] = variants.map((variant) => {
    const parts = [variant.option1, variant.option2, variant.option3].filter(
      (part): part is string => Boolean(part && part !== 'Default Title'),
    )
    const value = parts.length ? parts.join(' / ') : variant.title || 'Default'
    return {
      externalVariantId: String(variant.id),
      name: parts.length > 1 ? 'Options' : parts[0] ? 'Option' : 'Variant',
      value,
      price: toNumber(variant.price),
      stock: Math.max(0, Math.floor(toNumber(variant.inventory_quantity, 0))),
      sku: variant.sku?.trim() || null,
    }
  })

  const totalStock = mappedVariants.reduce((sum, v) => sum + v.stock, 0)
  const primary = mappedVariants[0]
  const status = product.status === 'active' ? 'active' : 'inactive'

  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(product.id),
    title: (product.title || 'Untitled product').trim().slice(0, 200),
    description: stripHtml(product.body_html || '').slice(0, 8000),
    price: primary?.price ?? 0,
    stock: totalStock,
    sku: primary?.sku ?? null,
    status,
    imageUrls: images.slice(0, 12),
    variants: mappedVariants.length > 1 ? mappedVariants : [],
  }

  return { ...dto, hash: await hashProductPayload(dto) }
}

type WooImage = { src?: string }
type WooVariation = {
  id: number | string
  price?: string | number
  regular_price?: string | number
  sku?: string | null
  stock_quantity?: number | null
  manage_stock?: boolean
  attributes?: Array<{ name?: string; option?: string }>
  status?: string
}

type WooProduct = {
  id: number | string
  name?: string
  description?: string | null
  short_description?: string | null
  price?: string | number
  regular_price?: string | number
  sku?: string | null
  stock_quantity?: number | null
  manage_stock?: boolean
  status?: string
  type?: string
  images?: WooImage[]
  variations?: number[]
  // When variations are expanded by the fetcher:
  _variations?: WooVariation[]
}

export async function mapWooProduct(product: WooProduct): Promise<CatalogProductDto> {
  const images: string[] = []
  for (const image of product.images ?? []) {
    const url = httpsUrl(image?.src)
    if (url) images.push(url)
  }

  const description = stripHtml(product.description || product.short_description || '').slice(0, 8000)
  const expanded = Array.isArray(product._variations) ? product._variations : []

  const mappedVariants: CatalogVariantDto[] = expanded.map((variant) => {
    const attrs = (variant.attributes ?? [])
      .map((attr) => attr.option)
      .filter((option): option is string => Boolean(option))
    const value = attrs.length ? attrs.join(' / ') : 'Default'
    return {
      externalVariantId: String(variant.id),
      name: attrs.length > 1 ? 'Options' : 'Option',
      value,
      price: toNumber(variant.price ?? variant.regular_price),
      stock: Math.max(0, Math.floor(toNumber(variant.stock_quantity, 0))),
      sku: variant.sku?.trim() || null,
    }
  })

  const totalStock = mappedVariants.length
    ? mappedVariants.reduce((sum, v) => sum + v.stock, 0)
    : Math.max(0, Math.floor(toNumber(product.stock_quantity, 0)))

  const price = mappedVariants[0]?.price ?? toNumber(product.price ?? product.regular_price)
  const status = product.status === 'publish' ? 'active' : 'inactive'

  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(product.id),
    title: (product.name || 'Untitled product').trim().slice(0, 200),
    description,
    price,
    stock: totalStock,
    sku: product.sku?.trim() || mappedVariants[0]?.sku || null,
    status,
    imageUrls: images.slice(0, 12),
    variants: mappedVariants.length > 1 ? mappedVariants : [],
  }

  return { ...dto, hash: await hashProductPayload(dto) }
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return base || 'product'
}

/** Magento 2 REST product. */
export async function mapMagentoProduct(product: Record<string, unknown>): Promise<CatalogProductDto> {
  const custom = Array.isArray(product.custom_attributes)
    ? (product.custom_attributes as Array<{ attribute_code?: string; value?: unknown }>)
    : []
  const attr = (code: string) =>
    custom.find((row) => row.attribute_code === code)?.value

  const description = stripHtml(String(attr('description') ?? attr('short_description') ?? ''))
  const media = Array.isArray(product.media_gallery_entries)
    ? (product.media_gallery_entries as Array<{ file?: string; disabled?: boolean }>)
    : []
  const baseMedia = String(
    (product.extension_attributes as { media_base_url?: string } | undefined)?.media_base_url || '',
  )
  const imageUrls: string[] = []
  for (const entry of media) {
    if (entry.disabled || !entry.file) continue
    const path = entry.file.startsWith('http')
      ? entry.file
      : `${baseMedia.replace(/\/$/, '')}/media/catalog/product${entry.file}`
    const url = httpsUrl(path)
    if (url) imageUrls.push(url)
  }

  const stockItem = (product.extension_attributes as {
    stock_item?: { qty?: number; is_in_stock?: boolean }
  } | undefined)?.stock_item

  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(product.id ?? product.sku ?? ''),
    title: String(product.name || 'Untitled product').trim().slice(0, 200),
    description: description.slice(0, 8000),
    price: toNumber(product.price),
    stock: Math.max(0, Math.floor(toNumber(stockItem?.qty, 0))),
    sku: typeof product.sku === 'string' ? product.sku : null,
    status: Number(product.status) === 1 ? 'active' : 'inactive',
    imageUrls: imageUrls.slice(0, 12),
    variants: [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}

/** Amazon Listings Items / catalog-ish summary. */
export async function mapAmazonListing(item: Record<string, unknown>): Promise<CatalogProductDto> {
  const summaries = Array.isArray(item.summaries) ? (item.summaries as Record<string, unknown>[]) : []
  const summary = summaries[0] ?? item
  const attributes = (item.attributes as Record<string, unknown> | undefined) ?? {}
  const title =
    String(summary.itemName ?? summary.title ?? attributes.item_name ?? 'Untitled product').slice(0, 200)
  const imagesRaw = Array.isArray(summary.mainImage)
    ? summary.mainImage
    : summary.mainImage
      ? [summary.mainImage]
      : Array.isArray(attributes.main_product_image_locator)
        ? attributes.main_product_image_locator
        : []
  const imageUrls: string[] = []
  for (const image of imagesRaw as Array<{ link?: string; url?: string } | string>) {
    const url = httpsUrl(typeof image === 'string' ? image : image.link || image.url)
    if (url) imageUrls.push(url)
  }
  const offers = Array.isArray(item.offers) ? (item.offers as Record<string, unknown>[]) : []
  const price = toNumber(
    offers[0]?.price && typeof offers[0].price === 'object'
      ? (offers[0].price as { amount?: unknown }).amount
      : attributes.list_price ?? summary.price,
  )
  const fulfillment = Array.isArray(item.fulfillmentAvailability)
    ? (item.fulfillmentAvailability as Array<{ quantity?: number }>)
    : []
  const stock = fulfillment.reduce((sum, row) => sum + Math.max(0, Math.floor(toNumber(row.quantity, 0))), 0)

  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(item.sku ?? summary.asin ?? summary.fnSku ?? crypto.randomUUID()),
    title,
    description: stripHtml(String(summary.status ?? '')).slice(0, 8000),
    price,
    stock,
    sku: typeof item.sku === 'string' ? item.sku : null,
    status: String(summary.status || 'BUYABLE').toUpperCase().includes('DISCOVERABLE') ||
      String(summary.status || '').toUpperCase().includes('BUYABLE') ||
      !summary.status
      ? 'active'
      : 'inactive',
    imageUrls: imageUrls.slice(0, 12),
    variants: [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}

/** Flipkart listing row. */
export async function mapFlipkartListing(item: Record<string, unknown>): Promise<CatalogProductDto> {
  const product = (item.product || item) as Record<string, unknown>
  const imageUrls: string[] = []
  const images = Array.isArray(product.images) ? product.images : []
  for (const image of images as Array<string | { url?: string }>) {
    const url = httpsUrl(typeof image === 'string' ? image : image.url)
    if (url) imageUrls.push(url)
  }
  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(item.product_id ?? item.fsn ?? item.sku_id ?? product.id ?? ''),
    title: String(product.title || product.name || item.sku_id || 'Untitled product').slice(0, 200),
    description: stripHtml(String(product.description || '')).slice(0, 8000),
    price: toNumber(item.price ?? product.price ?? item.mrp),
    stock: Math.max(0, Math.floor(toNumber(item.available_quantity ?? item.inventory ?? product.stock, 0))),
    sku: String(item.sku_id ?? item.sku ?? product.sku ?? '') || null,
    status: String(item.listing_status || item.status || 'ACTIVE').toUpperCase() === 'INACTIVE'
      ? 'inactive'
      : 'active',
    imageUrls: imageUrls.slice(0, 12),
    variants: [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}

/** BigCommerce catalog product. */
export async function mapBigCommerceProduct(product: Record<string, unknown>): Promise<CatalogProductDto> {
  const images: string[] = []
  for (const image of (product.images as Array<{ url_standard?: string; url_zoom?: string }> | undefined) ?? []) {
    const url = httpsUrl(image.url_standard || image.url_zoom)
    if (url) images.push(url)
  }
  const variants = Array.isArray(product.variants)
    ? (product.variants as Array<Record<string, unknown>>)
    : []
  const mappedVariants = variants.map((variant) => ({
    externalVariantId: String(variant.id),
    name: 'Option',
    value: String(variant.option_values
      ? (variant.option_values as Array<{ label?: string }>).map((v) => v.label).filter(Boolean).join(' / ')
      : variant.sku || 'Default'),
    price: toNumber(variant.price ?? product.price),
    stock: Math.max(0, Math.floor(toNumber(variant.inventory_level, 0))),
    sku: typeof variant.sku === 'string' ? variant.sku : null,
  }))

  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(product.id),
    title: String(product.name || 'Untitled product').slice(0, 200),
    description: stripHtml(String(product.description || '')).slice(0, 8000),
    price: toNumber(product.price),
    stock: mappedVariants.length
      ? mappedVariants.reduce((sum, row) => sum + row.stock, 0)
      : Math.max(0, Math.floor(toNumber(product.inventory_level, 0))),
    sku: typeof product.sku === 'string' ? product.sku : null,
    status: product.is_visible === false ? 'inactive' : 'active',
    imageUrls: images.slice(0, 12),
    variants: mappedVariants.length > 1 ? mappedVariants : [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}

/** Etsy listing. */
export async function mapEtsyListing(listing: Record<string, unknown>): Promise<CatalogProductDto> {
  const images: string[] = []
  for (const image of (listing.images as Array<{ url_fullxfull?: string; url_570xN?: string }> | undefined) ?? []) {
    const url = httpsUrl(image.url_fullxfull || image.url_570xN)
    if (url) images.push(url)
  }
  const inventory = listing.inventory as
    | { products?: Array<{ offerings?: Array<{ price?: { amount?: number; divisor?: number }; quantity?: number }>; sku?: string }> }
    | undefined
  const products = inventory?.products ?? []
  const variants = products.map((product, index) => {
    const offer = product.offerings?.[0]
    const amount = offer?.price?.amount
    const divisor = offer?.price?.divisor || 100
    return {
      externalVariantId: String(index + 1),
      name: 'Variant',
      value: product.sku || `Variant ${index + 1}`,
      price: amount != null ? amount / divisor : toNumber(listing.price && typeof listing.price === 'object' ? (listing.price as { amount?: number }).amount : listing.price) /
        (typeof listing.price === 'object' ? ((listing.price as { divisor?: number }).divisor || 100) : 1),
      stock: Math.max(0, Math.floor(toNumber(offer?.quantity, 0))),
      sku: product.sku || null,
    }
  })

  const priceObj = listing.price as { amount?: number; divisor?: number } | undefined
  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(listing.listing_id ?? listing.id ?? ''),
    title: String(listing.title || 'Untitled product').slice(0, 200),
    description: stripHtml(String(listing.description || '')).slice(0, 8000),
    price: priceObj?.amount != null
      ? priceObj.amount / (priceObj.divisor || 100)
      : variants[0]?.price ?? 0,
    stock: variants.length
      ? variants.reduce((sum, row) => sum + row.stock, 0)
      : Math.max(0, Math.floor(toNumber(listing.quantity, 0))),
    sku: variants[0]?.sku ?? null,
    status: String(listing.state || 'active') === 'active' ? 'active' : 'inactive',
    imageUrls: images.slice(0, 12),
    variants: variants.length > 1 ? variants : [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}

/** Generic JSON product for custom CMS / feed URLs. */
export async function mapGenericProduct(product: Record<string, unknown>): Promise<CatalogProductDto> {
  const imagesRaw = product.images ?? product.image_urls ?? product.imageUrls ?? product.image
  const imageList = Array.isArray(imagesRaw) ? imagesRaw : imagesRaw ? [imagesRaw] : []
  const imageUrls: string[] = []
  for (const image of imageList as Array<string | { url?: string; src?: string }>) {
    const url = httpsUrl(typeof image === 'string' ? image : image.url || image.src)
    if (url) imageUrls.push(url)
  }
  const dto: Omit<CatalogProductDto, 'hash'> = {
    externalProductId: String(product.id ?? product.sku ?? product.handle ?? crypto.randomUUID()),
    title: String(product.title ?? product.name ?? 'Untitled product').slice(0, 200),
    description: stripHtml(String(product.description ?? product.body_html ?? '')).slice(0, 8000),
    price: toNumber(product.price ?? product.sale_price),
    stock: Math.max(0, Math.floor(toNumber(product.stock ?? product.quantity ?? product.inventory, 0))),
    sku: typeof product.sku === 'string' ? product.sku : null,
    status: product.status === 'inactive' || product.active === false ? 'inactive' : 'active',
    imageUrls: imageUrls.slice(0, 12),
    variants: [],
  }
  return { ...dto, hash: await hashProductPayload(dto) }
}
