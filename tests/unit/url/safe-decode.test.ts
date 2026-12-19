import { describe, expect, it } from 'vitest'

import { listingBrowseFiltersFromRouteParams } from '~/commerce/lib/filters'
import { safeDecodeURIComponent } from '~/lib/url/safe-decode'
import { escapeIlikePattern } from '~/lib/url/like'

describe('safeDecodeURIComponent', () => {
  it('returns the raw value when the sequence is malformed', () => {
    expect(safeDecodeURIComponent('%', '%')).toBe('%')
    expect(safeDecodeURIComponent('100%', '100%')).toBe('100%')
  })

  it('decodes a valid sequence', () => {
    expect(safeDecodeURIComponent('hello%20world')).toBe('hello world')
  })
})

describe('escapeIlikePattern', () => {
  it('treats route wildcards as literal characters', () => {
    expect(escapeIlikePattern('%')).toBe('\\%')
    expect(escapeIlikePattern('soft_lessons')).toBe('soft\\_lessons')
    expect(escapeIlikePattern('100% cotton')).toBe('100\\% cotton')
  })
})

describe('listing browse variant filters', () => {
  it('does not throw on a percent sign in a variant value', () => {
    expect(() =>
      listingBrowseFiltersFromRouteParams({ v: 'Size:100%' }),
    ).not.toThrow()
  })
})
