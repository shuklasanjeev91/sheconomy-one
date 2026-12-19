import { describe, expect, it } from 'vitest'

import { authorizeSherpaTool, trustedShopId, trustedUserId } from '~/lib/ai/policy'

describe('SHERPA policy', () => {
  it('requires a session for private tools', () => {
    expect(authorizeSherpaTool('shop.create', { userId: null }).ok).toBe(false)
    expect(authorizeSherpaTool('order.lookup', { userId: null }).ok).toBe(false)
  })

  it('ignores claimed IDs that do not match the session', () => {
    expect(
      authorizeSherpaTool(
        'shop.create',
        { userId: 'user-1' },
        { userId: 'user-2' },
      ).ok,
    ).toBe(false)
    expect(trustedUserId({ userId: 'user-1' }, 'user-2')).toBe('user-1')
    expect(trustedShopId({ userId: 'user-1', shopId: 'shop-1' }, 'shop-9')).toBe('shop-1')
  })

  it('blocks publish, payment, and admin tools for members', () => {
    expect(authorizeSherpaTool('listing.publish', { userId: 'user-1' }).ok).toBe(false)
    expect(authorizeSherpaTool('admin.ban', { userId: 'user-1', role: 'U' }).ok).toBe(false)
  })

  it('requires an owned shop before saving a listing draft', () => {
    expect(authorizeSherpaTool('product.save_draft', { userId: 'user-1' }).ok).toBe(false)
    expect(
      authorizeSherpaTool('product.save_draft', { userId: 'user-1', shopId: 'shop-1' }).ok,
    ).toBe(true)
  })
})
