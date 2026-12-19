import { describe, expect, it } from 'vitest'

import { SHERPA_SPECIALISTS } from '~/lib/ai/agents'
import { routeSherpaAgent, wantsHumanHandoff } from '~/lib/ai/orchestrator'

describe('SHERPA orchestrator', () => {
  it('registers 40 logical specialists', () => {
    expect(SHERPA_SPECIALISTS).toHaveLength(40)
  })

  it('routes shopping discovery to the shopping agent', () => {
    expect(routeSherpaAgent('find a handmade necklace', 'commerce', 'home')).toMatchObject({
      agent: 'A04',
      family: 'shopping',
    })
    expect(routeSherpaAgent('order a handmade necklace', 'commerce', 'home').family).toBe('shopping')
    expect(routeSherpaAgent('classy necklace', 'commerce', 'search').agent).toBe('A04')
  })

  it('routes order and refund questions to customer support specialists', () => {
    expect(routeSherpaAgent('where is my order refund', 'commerce', 'orders')).toMatchObject({
      agent: 'A07',
      family: 'customer_support',
    })
    expect(routeSherpaAgent('where is my order', 'commerce', 'orders').agent).toBe('A06')
  })

  it('routes shop builder and KYC to vendor specialists', () => {
    expect(routeSherpaAgent('create a shop called Meera Studio', 'shop').agent).toBe('A10')
    expect(routeSherpaAgent('how do I finish seller KYC', 'shop').family).toBe('vendor_support')
  })

  it('routes ads and pricing to vendor growth', () => {
    expect(routeSherpaAgent('help me run a shop ad and improve pricing', 'shop').family).toBe(
      'vendor_growth',
    )
  })

  it('routes community and class questions to the matching agents', () => {
    expect(routeSherpaAgent('find events this weekend', 'community').agent).toBe('A27')
    expect(routeSherpaAgent('find events this weekend', 'commerce', 'home').family).toBe('community')
    expect(routeSherpaAgent('schedule a co-work meeting', 'cowork').agent).toBe('A34')
    expect(routeSherpaAgent('schedule a co-work meeting', 'commerce', 'home').family).toBe(
      'chat_cowork',
    )
  })

  it('hides the admin specialist from non-staff', () => {
    expect(routeSherpaAgent('open the admin console', 'account').agent).not.toBe('A39')
    expect(routeSherpaAgent('open the admin console', 'account', null, { isStaff: true }).agent).toBe(
      'A39',
    )
  })

  it('flags human handoff requests', () => {
    expect(wantsHumanHandoff('I want to talk to a human')).toBe(true)
    expect(wantsHumanHandoff('please talk to support')).toBe(true)
    expect(routeSherpaAgent('please connect me to a live agent', 'account').humanHandoff).toBe(true)
  })
})
