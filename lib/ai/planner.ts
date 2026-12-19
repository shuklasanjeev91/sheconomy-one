/**
 * Detect confirmation-gated SHErpa actions from the current user turn.
 */

import type { SherpaToolName } from '~/lib/ai/tools'

export type SherpaPlannedAction = {
  tool: SherpaToolName
  write: boolean
  shopName?: string
  listingTitle?: string
  listingId?: string
  query?: string
}

const UUID_RE =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i

function quotedName(message: string): string | undefined {
  const match = message.match(/["“](.+?)["”]/)
  const value = match?.[1]?.trim()
  return value && value.length >= 2 ? value.slice(0, 200) : undefined
}

function namedShop(message: string): string | undefined {
  const quoted = quotedName(message)
  if (quoted) return quoted
  const match = message.match(
    /\b(?:shop|store)(?:\s+called|\s+named)?\s+([A-Z0-9][\w'& -]{1,80})/i,
  )
  const value = match?.[1]?.trim()
  if (!value) return undefined
  if (/^(for|with|that|and|please)$/i.test(value)) return undefined
  return value.replace(/[.?!,]+$/, '').slice(0, 200)
}

export function planSherpaAction(
  message: string,
  context?: { listing_id?: unknown; listing_title?: unknown },
): SherpaPlannedAction | null {
  const lower = message.toLowerCase()
  const listingId =
    (typeof context?.listing_id === 'string' && context.listing_id) ||
    message.match(UUID_RE)?.[0] ||
    undefined

  if (/\b(create|open|start|build)\b.{0,40}\b(shop|store|storefront)\b/.test(lower)) {
    return { tool: 'shop.create', write: true, shopName: namedShop(message) }
  }
  if (/\b(check|available|availability)\b.{0,30}\bshop name\b/.test(lower) || /\bis .+ available\b/.test(lower)) {
    return { tool: 'shop.check_name', write: false, shopName: namedShop(message) ?? quotedName(message) }
  }
  if (
    /\b(save|create|add)\b.{0,40}\b(listing|product) draft\b/.test(lower) ||
    /\blist (?:this|a|my) product\b/.test(lower) ||
    /\bsave (?:this|the) listing\b/.test(lower)
  ) {
    return {
      tool: 'product.save_draft',
      write: true,
      listingTitle:
        quotedName(message) ||
        (typeof context?.listing_title === 'string' ? context.listing_title : undefined),
    }
  }
  if (/\b(add|put)\b.{0,20}\b(cart|bag)\b/.test(lower) && listingId) {
    return { tool: 'cart.add', write: true, listingId }
  }
  if (/\b(wishlist|favourite|favorite|save for later)\b/.test(lower) && listingId) {
    return { tool: 'wishlist.add', write: true, listingId }
  }
  if (/\b(support ticket|open a ticket|file a ticket)\b/.test(lower)) {
    return { tool: 'support.ticket.create', write: true }
  }
  if (/\b(where is my order|my orders|order status)\b/.test(lower)) {
    return { tool: 'order.lookup', write: false }
  }
  if (/\b(shop health|how is my shop|shop dashboard)\b/.test(lower)) {
    return { tool: 'shop.health', write: false }
  }
  if (/\b(find|search|show me)\b/.test(lower) && /\b(product|listing|necklace|saree|shop)\b/.test(lower)) {
    return { tool: 'search.listings', write: false, query: message }
  }
  return null
}

export function isWriteAssistAction(type: string): boolean {
  return ['add_to_cart', 'checkout', 'follow_shop', 'message_seller'].includes(type)
}
