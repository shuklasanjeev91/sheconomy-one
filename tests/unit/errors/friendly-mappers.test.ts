import { afterEach, describe, expect, it } from 'vitest'

import { toFriendlyGenderError } from '~/lib/gender-verification/errors'
import { toFriendlyListingError } from '~/lib/listing/listing.errors'
import { toFriendlyOrderError } from '~/lib/orders/order.errors'
import { toFriendlyShopError } from '~/lib/shop/shop.errors'

const ORIGINAL_DEV = (globalThis as { __DEV__?: boolean }).__DEV__

function setDev(value: boolean) {
  ;(globalThis as { __DEV__?: boolean }).__DEV__ = value
}

afterEach(() => {
  ;(globalThis as { __DEV__?: boolean }).__DEV__ = ORIGINAL_DEV
})

const SQL =
  'new row for relation "listings" violates check constraint "listings_price_check"'

describe('production friendly error mappers', () => {
  it('never returns blank or raw SQL for listing, shop, order, or verification', () => {
    setDev(false)
    for (const mapper of [
      toFriendlyListingError,
      toFriendlyShopError,
      toFriendlyOrderError,
      toFriendlyGenderError,
    ]) {
      const message = mapper(new Error(SQL))
      expect(message.length).toBeGreaterThan(0)
      expect(message).not.toMatch(/listings_price_check|relation "listings"|violates/i)
    }
  })
})
