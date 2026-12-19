/**
 * Plan a SHErpa turn: preview + confirmation for writes, reads without writes.
 */

import { authorizeSherpaTool } from '~/lib/ai/policy'
import { planSherpaAction } from '~/lib/ai/planner'
import { persistSherpaWorkflow } from '~/lib/ai/persist'
import {
  actorIsStaff,
  buildListingPreview,
  buildShopPreview,
  executeSherpaRead,
  resolveSherpaActor,
} from '~/lib/ai/execute'
import { getSherpaTool } from '~/lib/ai/tools'
import {
  cancelSherpaWorkflow,
  createSherpaWorkflow,
  hydrateSherpaWorkflow,
  listPendingSherpaWorkflows,
  requestSherpaApproval,
  shopCreateIdempotencyKey,
  transitionSherpaWorkflow,
  updateSherpaWorkflowPreview,
  type SherpaPreview,
  type SherpaWorkflow,
} from '~/lib/ai/workflows'
import { loadPendingSherpaWorkflow } from '~/lib/ai/persist'

async function buildTurnPreview(
  planned: NonNullable<ReturnType<typeof planSherpaAction>>,
  input: { message: string; context?: Record<string, unknown> },
): Promise<SherpaPreview | null> {
  const tool = getSherpaTool(planned.tool)
  if (planned.tool === 'shop.create' || planned.tool === 'shop.draft') {
    return buildShopPreview({ message: input.message, shopName: planned.shopName })
  }
  if (planned.tool === 'product.save_draft') {
    return buildListingPreview({
      message: input.message,
      title: planned.listingTitle,
      description:
        typeof input.context?.listing_description === 'string'
          ? input.context.listing_description
          : undefined,
      imageDataUrl:
        typeof input.context?.listing_image_data_url === 'string'
          ? input.context.listing_image_data_url
          : null,
    })
  }
  if (tool?.write) {
    return {
      kind: 'generic',
      title: tool.description,
      body: 'Confirm to continue. SHERPA will use your signed-in account.',
    }
  }
  return null
}

export async function prepareSherpaTurn(input: {
  message: string
  sessionId?: string | null
  context?: Record<string, unknown>
}): Promise<SherpaWorkflow | null> {
  const planned = planSherpaAction(input.message, input.context)
  if (!planned) return null

  const actor = await resolveSherpaActor()
  const tool = getSherpaTool(planned.tool)
  const policy = authorizeSherpaTool(planned.tool, actor)
  const preview = await buildTurnPreview(planned, input)

  const workflow = createSherpaWorkflow({
    userId: actor.userId,
    sessionId: input.sessionId,
    tool: planned.tool,
    payload: {
      message: input.message,
      shopName: planned.shopName,
      listingId: planned.listingId,
      query: planned.query,
      product: input.context?.product,
    },
    preview,
    idempotencyKey:
      planned.tool === 'shop.create'
        ? shopCreateIdempotencyKey(preview && preview.kind === 'shop' ? preview.name : planned.shopName || '')
        : null,
  })

  if (tool?.write) {
    if (!actor.userId) {
      return transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_INPUT', {
        preview,
        error: 'Sign in to confirm this action.',
      })
    }
    if (!policy.ok) {
      const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
        preview,
        error: policy.reason,
      })
      await persistSherpaWorkflow(failed)
      return failed
    }
    requestSherpaApproval(workflow.id, actor.userId)
    const waiting = transitionSherpaWorkflow(workflow.id, 'WAITING_FOR_APPROVAL', { preview })
    await persistSherpaWorkflow(waiting)
    return waiting
  }

  if (!policy.ok) {
    const failed = transitionSherpaWorkflow(workflow.id, 'FAILED', {
      preview,
      error: policy.reason,
    })
    await persistSherpaWorkflow(failed)
    return failed
  }

  try {
    const result = await executeSherpaRead(workflow, actor)
    const completed = transitionSherpaWorkflow(workflow.id, 'COMPLETED', { result })
    await persistSherpaWorkflow(completed)
    return completed
  } catch (error) {
    return transitionSherpaWorkflow(workflow.id, 'FAILED', {
      error: error instanceof Error ? error.message : 'Could not finish that lookup.',
    })
  }
}

export async function resumeSherpaWorkflow(): Promise<SherpaWorkflow | null> {
  const actor = await resolveSherpaActor()
  const local = listPendingSherpaWorkflows(actor.userId)[0]
  if (local) return local
  if (!actor.userId) return null
  const remote = await loadPendingSherpaWorkflow(actor.userId)
  if (remote) hydrateSherpaWorkflow(remote)
  return remote
}

export async function cancelSherpaTurn(id: string): Promise<SherpaWorkflow> {
  const next = cancelSherpaWorkflow(id)
  await persistSherpaWorkflow(next)
  return next
}

export async function editSherpaTurnPreview(
  id: string,
  preview: SherpaPreview,
): Promise<SherpaWorkflow> {
  const next = updateSherpaWorkflowPreview(id, preview)
  await persistSherpaWorkflow(next)
  return next
}

export { actorIsStaff }
