import { describe, expect, it } from 'vitest'

import {
  canEditShopProfile,
  canManageShop,
  canManageShopTeam,
  isShopOwner,
} from '~/lib/shop/shop.utils'
import { shopTeamRoleHint, shopTeamRoleLabel } from '~/lib/shop/shop-team'

const shop = { user_id: 'founder-1' }

describe('shop team access helpers', () => {
  it('recognizes the founder as shop owner', () => {
    expect(isShopOwner(shop, 'founder-1')).toBe(true)
    expect(isShopOwner(shop, 'other')).toBe(false)
  })

  it('lets founder, manager, and staff manage the shop', () => {
    expect(canManageShop(shop, 'founder-1', 'V')).toBe(true)
    expect(canManageShop(shop, 'manager-1', 'V', 'manager')).toBe(true)
    expect(canManageShop(shop, 'staff-1', 'V', 'staff')).toBe(true)
    expect(canManageShop(shop, 'outsider', 'V', null)).toBe(false)
    expect(canManageShop(shop, 'outsider', 'A')).toBe(true)
  })

  it('restricts shop profile edits to founder and manager', () => {
    expect(canEditShopProfile(shop, 'founder-1', 'V')).toBe(true)
    expect(canEditShopProfile(shop, 'manager-1', 'V', 'manager')).toBe(true)
    expect(canEditShopProfile(shop, 'staff-1', 'V', 'staff')).toBe(false)
  })

  it('restricts team management to founder and manager', () => {
    expect(canManageShopTeam(shop, 'founder-1', 'V')).toBe(true)
    expect(canManageShopTeam(shop, 'manager-1', 'V', 'manager')).toBe(true)
    expect(canManageShopTeam(shop, 'staff-1', 'V', 'staff')).toBe(false)
  })

  it('labels roles for founder UI', () => {
    expect(shopTeamRoleLabel('owner')).toBe('Founder')
    expect(shopTeamRoleLabel('manager')).toBe('Manager')
    expect(shopTeamRoleHint('staff')).toContain('listings')
  })
})
