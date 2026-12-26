import { describe, expect, it } from 'vitest'

import {
  pathFromNotificationUrl,
  rewriteLegacyNotificationPath,
} from '~/lib/notifications/push-config'

describe('notification paths', () => {
  it('rewrites legacy /security links to Security settings', () => {
    expect(rewriteLegacyNotificationPath('/security')).toBe('/settings/security')
    expect(pathFromNotificationUrl('/security')).toBe('/settings/security')
    expect(pathFromNotificationUrl('https://www.sheconomy.in/security')).toBe(
      '/settings/security',
    )
  })

  it('leaves current in-app paths unchanged', () => {
    expect(pathFromNotificationUrl('/settings/security')).toBe('/settings/security')
    expect(pathFromNotificationUrl('/community/post/abc')).toBe('/community/post/abc')
  })

  it('rewrites legacy blog and browse aliases', () => {
    expect(rewriteLegacyNotificationPath('/blogs/from-egypt-to-the-world-women-shaping-the-future')).toBe(
      '/blog/from-egypt-to-the-world-women-shaping-the-future',
    )
    expect(rewriteLegacyNotificationPath('/browse/categories')).toBe('/browse')
  })
})
