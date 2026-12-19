/**
 * SHErpa workflow state machine, confirmation, replay protection, and idempotency.
 * Persistence is best-effort; in-memory state keeps the sheet working if tables
 * are missing or the host is down.
 */

import type { SherpaToolName } from '~/lib/ai/tools'

export const SHERPA_WORKFLOW_STATES = [
  'CREATED',
  'PLANNING',
  'WAITING_FOR_INPUT',
  'VALIDATING',
  'WAITING_FOR_APPROVAL',
  'APPROVED',
  'EXECUTING',
  'VERIFYING',
  'COMPLETED',
  'FAILED',
  'PARTIALLY_COMPLETED',
  'CANCELLED',
] as const

export type SherpaWorkflowState = (typeof SHERPA_WORKFLOW_STATES)[number]

export type SherpaShopPreview = {
  kind: 'shop'
  name: string
  description: string
  categories: string[]
  currency: string
  nameAvailable: boolean | null
  checklist: Array<{ id: string; label: string; done: boolean }>
}

export type SherpaListingPreview = {
  kind: 'listing'
  title: string
  description: string
  tags: string[]
  price: number | null
  verifiedFields: string[]
  inferredFields: string[]
  listingType: 'physical'
}

export type SherpaGenericPreview = {
  kind: 'generic'
  title: string
  body: string
}

export type SherpaPreview = SherpaShopPreview | SherpaListingPreview | SherpaGenericPreview

export type SherpaApproval = {
  id: string
  workflowId: string
  userId: string
  tool: SherpaToolName
  expiresAt: number
  usedAt: number | null
}

export type SherpaWorkflow = {
  id: string
  userId: string | null
  sessionId: string | null
  tool: SherpaToolName
  state: SherpaWorkflowState
  preview: SherpaPreview | null
  input: Record<string, unknown>
  result: Record<string, unknown> | null
  error: string | null
  idempotencyKey: string | null
  approval: SherpaApproval | null
  createdAt: number
  updatedAt: number
}

export type SherpaIdempotencyRecord = {
  key: string
  userId: string
  tool: SherpaToolName
  result: Record<string, unknown>
}

const APPROVAL_TTL_MS = 30 * 60 * 1000

const workflows = new Map<string, SherpaWorkflow>()
const approvals = new Map<string, SherpaApproval>()
const idempotency = new Map<string, SherpaIdempotencyRecord>()

function now() {
  return Date.now()
}

function newId(prefix: string) {
  return `${prefix}-${now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function resetSherpaWorkflowStore() {
  workflows.clear()
  approvals.clear()
  idempotency.clear()
}

export function getSherpaWorkflow(id: string): SherpaWorkflow | null {
  return workflows.get(id) ?? null
}

export function listPendingSherpaWorkflows(userId: string | null): SherpaWorkflow[] {
  return [...workflows.values()].filter(
    (row) =>
      (row.state === 'WAITING_FOR_APPROVAL' || row.state === 'WAITING_FOR_INPUT') &&
      (userId ? row.userId === userId : row.userId == null),
  )
}

export function createSherpaWorkflow(input: {
  userId: string | null
  sessionId?: string | null
  tool: SherpaToolName
  payload?: Record<string, unknown>
  preview?: SherpaPreview | null
  idempotencyKey?: string | null
}): SherpaWorkflow {
  const createdAt = now()
  const workflow: SherpaWorkflow = {
    id: newId('wf'),
    userId: input.userId,
    sessionId: input.sessionId ?? null,
    tool: input.tool,
    state: 'CREATED',
    preview: input.preview ?? null,
    input: input.payload ?? {},
    result: null,
    error: null,
    idempotencyKey: input.idempotencyKey ?? null,
    approval: null,
    createdAt,
    updatedAt: createdAt,
  }
  workflows.set(workflow.id, workflow)
  return transitionSherpaWorkflow(workflow.id, 'PLANNING')
}

export function transitionSherpaWorkflow(
  id: string,
  state: SherpaWorkflowState,
  patch?: Partial<Pick<SherpaWorkflow, 'preview' | 'input' | 'result' | 'error' | 'idempotencyKey'>>,
): SherpaWorkflow {
  const current = workflows.get(id)
  if (!current) throw new Error('Workflow not found')
  const next: SherpaWorkflow = {
    ...current,
    ...patch,
    state,
    updatedAt: now(),
  }
  workflows.set(id, next)
  return next
}

export function requestSherpaApproval(workflowId: string, userId: string): SherpaApproval {
  const workflow = workflows.get(workflowId)
  if (!workflow) throw new Error('Workflow not found')
  if (workflow.userId && workflow.userId !== userId) {
    throw new Error('This approval belongs to another account.')
  }
  const approval: SherpaApproval = {
    id: newId('appr'),
    workflowId,
    userId,
    tool: workflow.tool,
    expiresAt: now() + APPROVAL_TTL_MS,
    usedAt: null,
  }
  approvals.set(approval.id, approval)
  const next = transitionSherpaWorkflow(workflowId, 'WAITING_FOR_APPROVAL')
  next.approval = approval
  workflows.set(workflowId, next)
  return approval
}

export function consumeSherpaApproval(input: {
  approvalId: string
  userId: string
  workflowId: string
  at?: number
}): { ok: true; approval: SherpaApproval } | { ok: false; reason: string } {
  const approval = approvals.get(input.approvalId)
  const at = input.at ?? now()
  if (!approval) return { ok: false, reason: 'That confirmation is no longer valid.' }
  if (approval.userId !== input.userId) {
    return { ok: false, reason: 'That confirmation belongs to another account.' }
  }
  if (approval.workflowId !== input.workflowId) {
    return { ok: false, reason: 'That confirmation does not match this action.' }
  }
  if (approval.usedAt) return { ok: false, reason: 'That confirmation was already used.' }
  if (approval.expiresAt <= at) return { ok: false, reason: 'That confirmation expired. Ask again.' }
  approval.usedAt = at
  approvals.set(approval.id, approval)
  const workflow = workflows.get(input.workflowId)
  if (workflow) {
    workflow.approval = approval
    workflow.state = 'APPROVED'
    workflow.updatedAt = at
    workflows.set(workflow.id, workflow)
  }
  return { ok: true, approval }
}

export function cancelSherpaWorkflow(id: string): SherpaWorkflow {
  return transitionSherpaWorkflow(id, 'CANCELLED')
}

export function rememberIdempotentResult(record: SherpaIdempotencyRecord) {
  idempotency.set(`${record.userId}:${record.tool}:${record.key}`, record)
}

export function readIdempotentResult(
  userId: string,
  tool: SherpaToolName,
  key: string,
): SherpaIdempotencyRecord | null {
  return idempotency.get(`${userId}:${tool}:${key}`) ?? null
}

export function shopCreateIdempotencyKey(shopName: string): string {
  return shopName.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function updateSherpaWorkflowPreview(id: string, preview: SherpaPreview): SherpaWorkflow {
  return transitionSherpaWorkflow(id, workflows.get(id)?.state ?? 'WAITING_FOR_APPROVAL', { preview })
}

export function hydrateSherpaWorkflow(workflow: SherpaWorkflow) {
  workflows.set(workflow.id, workflow)
  if (workflow.approval) approvals.set(workflow.approval.id, workflow.approval)
}
