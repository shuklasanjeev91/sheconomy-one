import { describe, expect, it } from 'vitest'

import { programSearchNeedles } from '~/class/lib/program-search-needles'

describe('programSearchNeedles', () => {
  it('pulls topic words out of a class question', () => {
    expect(programSearchNeedles('find a leadership class')).toEqual(['leadership'])
  })

  it('keeps a direct class title query', () => {
    expect(programSearchNeedles('leadership')).toEqual(['leadership'])
  })
})
