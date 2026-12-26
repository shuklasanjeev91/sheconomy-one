import { describe, expect, it } from 'vitest'

import { classProgramPlayerMaxHeight } from '~/class/lib/program-player-layout'

describe('class program player layout', () => {
  it('keeps a 16:9 player on phones', () => {
    expect(classProgramPlayerMaxHeight(430, 932)).toBeNull()
  })

  it('caps the iPad player so the program title stays on screen', () => {
    const landscape = classProgramPlayerMaxHeight(1366, 1024)
    expect(landscape).toBeGreaterThanOrEqual(240)
    expect(landscape).toBeLessThanOrEqual(480)
    expect(landscape).toBeLessThan(1024 * 0.6)

    const portrait = classProgramPlayerMaxHeight(1024, 1366)
    expect(portrait).toBe(480)
  })
})
