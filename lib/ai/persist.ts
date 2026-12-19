/**
 * Best-effort persistence for SHErpa workflows. Chat keeps working if tables
 * are missing or the user is a guest.
 */

import { supabase } from '~/lib/supabase'
import type { SherpaWorkflow } from '~/lib/ai/workflows'

type LooseQuery = {
  upsert: (values: Record<string, unknown>) => Promise<unknown>
  insert: (values: Record<string, unknown>) => Promise<unknown>
  select: (columns: string) => LooseQuery
  eq: (column: string, value: unknown) => LooseQuery
  is: (column: string, value: unknown) => LooseQuery
  order: (column: string, options?: { ascending?: boolean }) => LooseQuery
  limit: (count: number) => LooseQuery
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null }>
}

function sherpaTable(name: string): LooseQuery {
  return (supabase as unknown as { from: (table: string) => LooseQuery }).from(name)
}

export async function persistSherpaWorkflow(workflow: SherpaWorkflow): Promise<void> {
  if (!workflow.userId) return
  try {
    await sherpaTable('sherpa_workflows').upsert({
      id: workflow.id,
      user_id: workflow.userId,
      session_id: workflow.sessionId,
      tool_name: workflow.tool,
      state: workflow.state,
      preview: workflow.preview,
      input: workflow.input,
      result: workflow.result,
      error: workflow.error,
      idempotency_key: workflow.idempotencyKey,
      updated_at: new Date(workflow.updatedAt).toISOString(),
    })
    if (workflow.approval) {
      await sherpaTable('sherpa_action_approvals').upsert({
        id: workflow.approval.id,
        workflow_id: workflow.id,
        user_id: workflow.userId,
        tool_name: workflow.tool,
        expires_at: new Date(workflow.approval.expiresAt).toISOString(),
        used_at: workflow.approval.usedAt ? new Date(workflow.approval.usedAt).toISOString() : null,
      })
    }
    await sherpaTable('sherpa_workflow_steps').upsert({
      id: `step-${workflow.id}-${workflow.state}`,
      workflow_id: workflow.id,
      user_id: workflow.userId,
      step_name: workflow.tool,
      state: workflow.state,
      detail: { preview: workflow.preview, error: workflow.error },
    })
    await sherpaTable('sherpa_action_requests').upsert({
      id: `req-${workflow.id}`,
      workflow_id: workflow.id,
      user_id: workflow.userId,
      tool_name: workflow.tool,
      payload: workflow.input,
    })
    if (workflow.state === 'COMPLETED' || workflow.state === 'FAILED' || workflow.state === 'CANCELLED') {
      await sherpaTable('sherpa_action_results').upsert({
        id: `res-${workflow.id}`,
        workflow_id: workflow.id,
        user_id: workflow.userId,
        tool_name: workflow.tool,
        ok: workflow.state === 'COMPLETED',
        result: workflow.result ?? { error: workflow.error },
      })
    }
    await sherpaTable('sherpa_action_audit').insert({
      user_id: workflow.userId,
      workflow_id: workflow.id,
      event: workflow.state,
      detail: { tool: workflow.tool },
    })
  } catch {
    // Tables may not exist yet on a local checkout; in-memory workflow still runs.
  }
}

export async function loadPendingSherpaWorkflow(
  userId: string,
): Promise<SherpaWorkflow | null> {
  try {
    const { data } = await sherpaTable('sherpa_workflows')
      .select('*')
      .eq('user_id', userId)
      .eq('state', 'WAITING_FOR_APPROVAL')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!data) return null
    const { data: approval } = await sherpaTable('sherpa_action_approvals')
      .select('*')
      .eq('workflow_id', data.id)
      .is('used_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    return {
      id: String(data.id),
      userId,
      sessionId: data.session_id ? String(data.session_id) : null,
      tool: data.tool_name as SherpaWorkflow['tool'],
      state: data.state as SherpaWorkflow['state'],
      preview: (data.preview as SherpaWorkflow['preview']) ?? null,
      input: (data.input ?? {}) as Record<string, unknown>,
      result: (data.result ?? null) as Record<string, unknown> | null,
      error: typeof data.error === 'string' ? data.error : null,
      idempotencyKey: typeof data.idempotency_key === 'string' ? data.idempotency_key : null,
      approval: approval
        ? {
            id: String(approval.id),
            workflowId: String(data.id),
            userId,
            tool: approval.tool_name as SherpaWorkflow['tool'],
            expiresAt: new Date(String(approval.expires_at)).getTime(),
            usedAt: approval.used_at ? new Date(String(approval.used_at)).getTime() : null,
          }
        : null,
      createdAt: new Date(String(data.created_at)).getTime(),
      updatedAt: new Date(String(data.updated_at)).getTime(),
    }
  } catch {
    return null
  }
}

export async function persistIdempotency(input: {
  userId: string
  tool: string
  key: string
  result: Record<string, unknown>
}): Promise<void> {
  try {
    await sherpaTable('sherpa_idempotency_keys').upsert({
      user_id: input.userId,
      tool_name: input.tool,
      idempotency_key: input.key,
      result: input.result,
    })
  } catch {
    // Ignore missing tables.
  }
}

export async function readPersistedIdempotency(
  userId: string,
  tool: string,
  key: string,
): Promise<Record<string, unknown> | null> {
  try {
    const { data } = await sherpaTable('sherpa_idempotency_keys')
      .select('result')
      .eq('user_id', userId)
      .eq('tool_name', tool)
      .eq('idempotency_key', key)
      .maybeSingle()
    return (data?.result as Record<string, unknown> | undefined) ?? null
  } catch {
    return null
  }
}
