import { describe, expect, it } from 'vitest'

import {
  canApplyForBlueTick,
  type BlueVerificationRequest,
} from '~/community/lib/blue-verification'

function request(
  partial: Partial<BlueVerificationRequest> = {},
): BlueVerificationRequest {
  return {
    id: 'req-1',
    user_id: 'user-1',
    status: 'pending',
    category: 'identity',
    statement: 'I am a public founder with press coverage and a live storefront.',
    evidence_urls: [],
    reviewer_id: null,
    review_note: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
    ...partial,
  }
}

describe('canApplyForBlueTick', () => {
  it('allows human-verified complete profiles without a pending request', () => {
    expect(
      canApplyForBlueTick({
        isVerified: true,
        blueVerified: false,
        profileCompletion: 80,
      }),
    ).toEqual({ ok: true, reason: null })
  })

  it('blocks when already blue-verified', () => {
    expect(
      canApplyForBlueTick({
        isVerified: true,
        blueVerified: true,
        profileCompletion: 100,
      }).ok,
    ).toBe(false)
  })

  it('blocks when human verification is missing', () => {
    const result = canApplyForBlueTick({
      isVerified: false,
      blueVerified: false,
      profileCompletion: 90,
    })
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/human verification/i)
  })

  it('blocks incomplete profiles', () => {
    const result = canApplyForBlueTick({
      isVerified: true,
      blueVerified: false,
      profileCompletion: 20,
    })
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/profile/i)
  })

  it('blocks when a request is already pending', () => {
    const result = canApplyForBlueTick({
      isVerified: true,
      blueVerified: false,
      profileCompletion: 90,
      pendingRequest: request({ status: 'pending' }),
    })
    expect(result.ok).toBe(false)
    expect(result.reason).toMatch(/pending/i)
  })

  it('allows re-apply after a rejected request', () => {
    expect(
      canApplyForBlueTick({
        isVerified: true,
        blueVerified: false,
        profileCompletion: 90,
        pendingRequest: request({ status: 'rejected' }),
      }),
    ).toEqual({ ok: true, reason: null })
  })
})
