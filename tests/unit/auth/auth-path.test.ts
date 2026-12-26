import { describe, expect, it } from 'vitest'

import { isAuthPath } from '~/lib/auth/auth-path'

describe('auth path chromeless aliases', () => {
  it('treats short sign-in URLs as auth screens', () => {
    expect(isAuthPath('/auth/sign-in')).toBe(true)
    expect(isAuthPath('/sign-in')).toBe(true)
    expect(isAuthPath('/login')).toBe(true)
    expect(isAuthPath('/signup')).toBe(true)
    expect(isAuthPath('/wallet')).toBe(false)
    expect(isAuthPath('/')).toBe(false)
  })
})
