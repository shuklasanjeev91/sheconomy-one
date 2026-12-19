import { describe, expect, it } from 'vitest'

import { buildPageTitle, stripSiteNameSuffix } from '~/lib/seo/seo'

describe('page titles', () => {
  it('does not duplicate the SHEconomy brand suffix', () => {
    expect(stripSiteNameSuffix('From Morocco | SHEconomy')).toBe('From Morocco')
    expect(buildPageTitle('From Morocco | SHEconomy')).toBe('From Morocco | SHEconomy')
    expect(buildPageTitle('Blog')).toBe('Blog | SHEconomy')
  })

  it('keeps titles that already start with the brand', () => {
    expect(buildPageTitle('SHEconomy — Marketplace & Community for Women')).toBe(
      'SHEconomy — Marketplace & Community for Women',
    )
  })
})
