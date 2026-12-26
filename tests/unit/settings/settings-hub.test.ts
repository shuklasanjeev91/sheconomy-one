import { describe, expect, it } from 'vitest'

import {
  getMobileBackFallback,
  isMobileRootPath,
  isVendorConsoleHub,
  shouldShowMobileBack,
} from '~/lib/navigation/mobile-back'
import { appRoutes } from '~/lib/routes'

describe('settings hub routes', () => {
  it('builds section hrefs under /settings', () => {
    expect(String(appRoutes.settings)).toBe('/settings')
    expect(String(appRoutes.settingsSection('account'))).toBe('/settings/account')
    expect(String(appRoutes.settingsSection('security'))).toBe('/settings/security')
    expect(String(appRoutes.settingsSection('co-work'))).toBe('/settings/co-work')
  })
})

describe('settings mobile back', () => {
  it('treats hub as root and sections as drill-ins', () => {
    expect(isMobileRootPath('/settings')).toBe(true)
    expect(shouldShowMobileBack('/settings')).toBe(false)
    expect(shouldShowMobileBack('/settings/account')).toBe(true)
    // Mobile list→detail: section falls back to hub.
    expect(getMobileBackFallback('/settings/commerce')).toBe('/settings')
    expect(getMobileBackFallback('/settings')).toBe('/community')
  })
})

describe('seller dashboard mobile back', () => {
  it('shows back on Manage Shop and nested seller screens', () => {
    expect(shouldShowMobileBack('/vendor')).toBe(true)
    expect(shouldShowMobileBack('/vendor/myshop')).toBe(true)
    expect(shouldShowMobileBack('/vendor/orders')).toBe(true)
  })

  it('leaves Manage Shop to marketplace home, and nested seller pages to the shop hub', () => {
    expect(getMobileBackFallback('/vendor/myshop')).toBe('/')
    expect(getMobileBackFallback('/vendor')).toBe('/')
    expect(getMobileBackFallback('/vendor/orders')).toBe('/vendor/myshop')
  })

  it('treats the seller dashboard as the Manage Shop hub', () => {
    expect(isVendorConsoleHub('/vendor')).toBe(true)
    expect(isVendorConsoleHub('/vendor/')).toBe(true)
    expect(isVendorConsoleHub('/vendor/myshop')).toBe(true)
    expect(isVendorConsoleHub('/vendor/orders')).toBe(false)
    expect(isVendorConsoleHub('/')).toBe(false)
  })
})
