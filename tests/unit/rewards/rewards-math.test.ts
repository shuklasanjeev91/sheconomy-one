import { describe, expect, it } from 'vitest'

import {
  CASHBACK_CAP_INR,
  MIN_REDEEM_POINTS,
  estimateOrderCashback,
  estimateOrderShePoints,
  normalizeRedeemPoints,
  pointsToInr,
} from '~/lib/rewards'
import { REWARDS_BRAND } from '~/lib/rewards/copy'

describe('estimateOrderCashback', () => {
  it('applies 1% with ₹100 cap', () => {
    expect(estimateOrderCashback(1000)).toBe(10)
    expect(estimateOrderCashback(20000)).toBe(CASHBACK_CAP_INR)
    expect(estimateOrderCashback(0)).toBe(0)
  })
})

describe('estimateOrderShePoints', () => {
  it('awards 10 pts per ₹100 spent', () => {
    expect(estimateOrderShePoints(99)).toBe(0)
    expect(estimateOrderShePoints(100)).toBe(10)
    expect(estimateOrderShePoints(999)).toBe(90)
    expect(estimateOrderShePoints(1000)).toBe(100)
  })
})

describe('redeem math', () => {
  it('converts 100 pts to ₹1 and enforces min redeem', () => {
    expect(pointsToInr(500)).toBe(5)
    expect(pointsToInr(550)).toBe(5)
    expect(normalizeRedeemPoints(499)).toBe(0)
    expect(normalizeRedeemPoints(MIN_REDEEM_POINTS)).toBe(500)
    expect(normalizeRedeemPoints(599)).toBe(500)
    expect(normalizeRedeemPoints(600)).toBe(600)
  })
})

describe('rewards brand copy', () => {
  it('never implies seller commission funds rewards', () => {
    const blob = [
      REWARDS_BRAND.tagline,
      REWARDS_BRAND.howWeStayFree,
      REWARDS_BRAND.sellerPitch,
      REWARDS_BRAND.softLaunch,
    ].join(' ')
    expect(blob.toLowerCase()).toContain('100%')
    expect(blob.toLowerCase()).toMatch(/ads|payment/)
    expect(blob.toLowerCase()).not.toMatch(/seller commission funds|take rate on sellers/)
  })
})
