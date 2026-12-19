import { describe, expect, it } from 'vitest'

import {
  isFashionCategory,
  isSizeVariationGroup,
  resolveFashionSizeChart,
  shouldShowSizeChart,
} from '~/commerce/lib/fashion-size-chart'

describe('fashion-size-chart', () => {
  it('treats Size (and blouse size) as apparel size axes', () => {
    expect(isSizeVariationGroup('Size')).toBe(true)
    expect(isSizeVariationGroup('Select Size')).toBe(true)
    expect(isSizeVariationGroup('Available Sizes')).toBe(true)
    expect(isSizeVariationGroup('Blouse Size')).toBe(true)
    expect(isSizeVariationGroup('Size / Stitching Option')).toBe(true)
    expect(isSizeVariationGroup('UK')).toBe(true)
  })

  it('ignores pack/canvas/weight size axes', () => {
    expect(isSizeVariationGroup('Pack Size')).toBe(false)
    expect(isSizeVariationGroup('Pack Size / Net Weight')).toBe(false)
    expect(isSizeVariationGroup('Canvas Size')).toBe(false)
    expect(isSizeVariationGroup('Color')).toBe(false)
  })

  it('shows a generic chart whenever a size group exists (even numeric category ids)', () => {
    expect(shouldShowSizeChart({ category: '641', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: '', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: 'Sarees', hasSizeGroup: true })).toBe(true)
    expect(shouldShowSizeChart({ category: 'Sarees', hasSizeGroup: false })).toBe(false)
  })

  it('still recognizes named fashion categories', () => {
    expect(isFashionCategory('Sarees')).toBe(true)
    expect(isFashionCategory('Suit Sets & Salwar Suits')).toBe(true)
    expect(isFashionCategory('641')).toBe(false)
  })

  it('falls back to a standard women tops chart when category is unknown', () => {
    const chart = resolveFashionSizeChart('641', ['S', 'M', 'L'])
    expect(chart.title).toBe('Size chart')
    expect(chart.rows.some((row) => row.size === 'S')).toBe(true)
    expect(chart.columns.map((c) => c.key)).toEqual(['bust', 'waist', 'hip'])
  })
})
