import { assertEquals } from 'jsr:@std/assert@1'
import { resolveSherpaAgent, sherpaRequiresConfirmation } from './sherpa-orchestrator.ts'

Deno.test('routes marketplace product discovery to shopping advisor', () => {
  assertEquals(resolveSherpaAgent('commerce', 'shop_buy').id, 'shopping_advisor')
})

Deno.test('routes order and refund questions to order specialist', () => {
  assertEquals(resolveSherpaAgent('commerce', 'returns').id, 'orders_returns')
})

Deno.test('routes vendor dashboard to vendor operations', () => {
  assertEquals(resolveSherpaAgent('shop', 'seller', 'dashboard').id, 'vendor_operations')
})

Deno.test('routes vendor analytics to growth specialist', () => {
  assertEquals(resolveSherpaAgent('shop', 'seller', 'analytics').id, 'vendor_growth')
})

Deno.test('routes communication and learning to their specialists', () => {
  assertEquals(resolveSherpaAgent('chat', 'chat').id, 'messaging')
  assertEquals(resolveSherpaAgent('class', 'class').id, 'learning')
  assertEquals(resolveSherpaAgent('cowork', 'cowork').id, 'cowork')
})

Deno.test('only safe navigation-style actions bypass confirmation', () => {
  assertEquals(sherpaRequiresConfirmation('navigate'), false)
  assertEquals(sherpaRequiresConfirmation('open_cart'), false)
  assertEquals(sherpaRequiresConfirmation('refund'), true)
  assertEquals(sherpaRequiresConfirmation('send_message'), true)
  assertEquals(sherpaRequiresConfirmation('schedule_meeting'), true)
})
