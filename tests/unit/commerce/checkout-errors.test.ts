import { describe, expect, it } from 'vitest'

import { toFriendlyCheckoutError } from '~/commerce/lib/checkout-errors'

describe('toFriendlyCheckoutError', () => {
  it('scrubs the warehouse mirror Postgres error from checkout toasts', () => {
    expect(toFriendlyCheckoutError('record "old" has no field "quantity"')).toMatch(/reserve stock/i)
  })

  it('keeps short human edge-function messages', () => {
    expect(toFriendlyCheckoutError('Cart item unavailable')).toMatch(/no longer available/i)
  })

  it('maps network failures', () => {
    expect(toFriendlyCheckoutError('Failed to fetch')).toMatch(/network/i)
  })
})
