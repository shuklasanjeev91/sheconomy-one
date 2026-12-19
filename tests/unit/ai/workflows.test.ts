import { beforeEach, describe, expect, it } from 'vitest'

import {
  consumeSherpaApproval,
  createSherpaWorkflow,
  readIdempotentResult,
  rememberIdempotentResult,
  cancelSherpaWorkflow,
  listPendingSherpaWorkflows,
  requestSherpaApproval,
  resetSherpaWorkflowStore,
  shopCreateIdempotencyKey,
  transitionSherpaWorkflow,
  updateSherpaWorkflowPreview,
} from '~/lib/ai/workflows'
import { planSherpaAction } from '~/lib/ai/planner'

describe('SHERPA workflows', () => {
  beforeEach(() => {
    resetSherpaWorkflowStore()
  })

  it('plans shop create as a write that needs confirmation', () => {
    expect(planSherpaAction('please create a shop called "Meera Studio"')).toMatchObject({
      tool: 'shop.create',
      write: true,
      shopName: 'Meera Studio',
    })
  })

  it('plans listing draft save from the current product context', () => {
    expect(
      planSherpaAction('save this listing draft', {
        listing_id: '11111111-1111-4111-8111-111111111111',
        listing_title: 'Meera Bracelet',
      }),
    ).toMatchObject({
      tool: 'product.save_draft',
      write: true,
      listingTitle: 'Meera Bracelet',
    })
  })

  it('resumes a guest workflow that is waiting for sign-in', () => {
    const workflow = createSherpaWorkflow({
      userId: null,
      tool: 'shop.create',
      payload: { shopName: 'Meera Studio' },
    })
    transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_INPUT')
    expect(listPendingSherpaWorkflows(null)[0]?.id).toBe(workflow.id)
  })

  it('cancels a waiting workflow without executing', () => {
    const workflow = createSherpaWorkflow({
      userId: 'user-1',
      tool: 'shop.create',
      payload: { shopName: 'Meera Studio' },
    })
    requestSherpaApproval(workflow.id, 'user-1')
    expect(cancelSherpaWorkflow(workflow.id).state).toBe('CANCELLED')
  })

  it('keeps edited listing preview fields on the workflow', () => {
    const workflow = createSherpaWorkflow({
      userId: 'user-1',
      tool: 'product.save_draft',
      preview: {
        kind: 'listing',
        title: 'Draft',
        description: 'From the seller',
        tags: [],
        price: null,
        verifiedFields: ['title', 'description'],
        inferredFields: [],
        listingType: 'physical',
      },
    })
    const next = updateSherpaWorkflowPreview(workflow.id, {
      kind: 'listing',
      title: 'Meera Bracelet',
      description: 'Handmade beads',
      tags: [],
      price: null,
      verifiedFields: ['title', 'description'],
      inferredFields: [],
      listingType: 'physical',
    })
    expect(next.preview).toMatchObject({ title: 'Meera Bracelet', description: 'Handmade beads' })
  })

  it('requires a fresh unused approval', () => {
    const workflow = createSherpaWorkflow({
      userId: 'user-1',
      tool: 'shop.create',
      payload: { shopName: 'Meera Studio' },
    })
    const approval = requestSherpaApproval(workflow.id, 'user-1')
    expect(
      consumeSherpaApproval({
        approvalId: approval.id,
        userId: 'user-1',
        workflowId: workflow.id,
      }).ok,
    ).toBe(true)
    expect(
      consumeSherpaApproval({
        approvalId: approval.id,
        userId: 'user-1',
        workflowId: workflow.id,
      }),
    ).toMatchObject({ ok: false })
  })

  it('rejects expired and foreign approvals', () => {
    const workflow = createSherpaWorkflow({
      userId: 'user-1',
      tool: 'shop.create',
    })
    const approval = requestSherpaApproval(workflow.id, 'user-1')
    expect(
      consumeSherpaApproval({
        approvalId: approval.id,
        userId: 'user-2',
        workflowId: workflow.id,
      }).ok,
    ).toBe(false)
    expect(
      consumeSherpaApproval({
        approvalId: approval.id,
        userId: 'user-1',
        workflowId: workflow.id,
        at: approval.expiresAt + 1,
      }).ok,
    ).toBe(false)
  })

  it('returns the same shop create result for an idempotent key', () => {
    const key = shopCreateIdempotencyKey('Meera  Studio')
    rememberIdempotentResult({
      key,
      userId: 'user-1',
      tool: 'shop.create',
      result: { shopId: 'shop-1' },
    })
    expect(readIdempotentResult('user-1', 'shop.create', key)?.result).toEqual({ shopId: 'shop-1' })
    expect(shopCreateIdempotencyKey('meera studio')).toBe(key)
  })
})
