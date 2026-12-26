import { describe, expect, it } from 'vitest'

import { categoryLookupKeys } from '~/commerce/lib/seo-urls'

describe('category lookup keys', () => {
  it('maps short names onto marketplace seo slugs', () => {
    expect(categoryLookupKeys('fashion')).toEqual(['fashion', 'mkt-fashion'])
    expect(categoryLookupKeys('Fashion')).toEqual(['Fashion', 'fashion', 'mkt-fashion'])
    expect(categoryLookupKeys('mkt-fashion')).toEqual(['mkt-fashion'])
  })
})
