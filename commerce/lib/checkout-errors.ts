/**
 * Map raw checkout / payment-start errors to shopper-facing copy.
 * Keeps Postgres / PayU internals out of toasts on web and native.
 */

const STOCK_INTERNAL =
  /record ["']?old["']? has no field|has no field ["']?quantity["']?|pl\/pgsql|warehouse_inventory|_mirror_listing_qty/i

const STOCK_UNAVAILABLE =
  /out of stock|insufficient (?:stock|quantity)|not enough (?:stock|inventory)|unavailable|sold out/i

const ADDRESS =
  /shipping address|billing address|address (?:required|invalid|missing)|phone (?:required|verif)/i

const CART =
  /cart (?:empty|not found|item)|no items? (?:in|selected)|selected items?/i

const PAYMENT_SETUP =
  /payment (?:setup|step|provider)|payu|shepay|kyc|merchant|credentials|split checkout/i

const AUTH = /not authenticated|jwt|sign in|unauthorized|session expired/i

const NETWORK = /network|fetch failed|timeout|failed to (?:send|fetch)|ECONN|ENOTFOUND/i

export function toFriendlyCheckoutError(
  error: unknown,
  fallback = 'Checkout failed. Please try again.',
): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : ''
  const message = raw.trim()
  if (!message) return fallback

  if (STOCK_INTERNAL.test(message)) {
    return 'We couldn’t reserve stock for this order. Please try again in a moment.'
  }
  if (STOCK_UNAVAILABLE.test(message)) {
    return 'One or more items are no longer available. Refresh your cart and try again.'
  }
  if (ADDRESS.test(message)) {
    return 'Check your delivery address and phone, then try again.'
  }
  if (CART.test(message)) {
    return 'Your cart changed. Refresh and select your items again.'
  }
  if (AUTH.test(message)) {
    return 'Please sign in again to complete checkout.'
  }
  if (NETWORK.test(message)) {
    return 'Network issue — check your connection and try again.'
  }
  if (PAYMENT_SETUP.test(message) && /incomplete|not ready|failed|error|invalid/i.test(message)) {
    return 'Payment couldn’t start. Try another method or retry in a moment.'
  }

  // Hide other low-level Postgres / RPC noise.
  if (/^ERROR:\s*|SQLSTATE|42703|P0001|permission denied for/i.test(message)) {
    return fallback
  }

  // Prefer short, human messages already returned by the edge function.
  if (message.length <= 180 && !/[_{}]/.test(message)) return message

  return fallback
}
