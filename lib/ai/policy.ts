/**
 * SHErpa policy — never trust client user/shop IDs.
 */

import { canAccessStaffConsole } from '~/features/admin/staff-console'
import type { UserRole } from '~/lib/profile/profile.type'
import { getSherpaTool, isBlockedSherpaTool, type SherpaToolDefinition } from '~/lib/ai/tools'

export type SherpaActor = {
  userId: string | null
  role?: UserRole | string | null
  shopId?: string | null
}

export type SherpaPolicyDecision = {
  ok: boolean
  reason: string | null
}

export function isSherpaStaff(role: string | null | undefined): boolean {
  return canAccessStaffConsole((role ?? null) as UserRole | null)
}

export function authorizeSherpaTool(
  toolName: string,
  actor: SherpaActor,
  claimed?: { userId?: string | null; shopId?: string | null },
): SherpaPolicyDecision {
  if (isBlockedSherpaTool(toolName)) {
    return { ok: false, reason: 'That action stays in the secure SHEconomy screens.' }
  }

  const tool = getSherpaTool(toolName)
  if (!tool) return { ok: false, reason: 'That action is not available in SHERPA yet.' }

  if (claimed?.userId && actor.userId && claimed.userId !== actor.userId) {
    return { ok: false, reason: 'SHERPA can only act for the signed-in account.' }
  }

  if (tool.permission !== 'public' && !actor.userId) {
    return { ok: false, reason: 'Sign in to continue with this action.' }
  }

  if (tool.permission === 'seller' && !actor.shopId && tool.write) {
    return { ok: false, reason: 'Create a shop before saving a listing draft.' }
  }

  if (tool.permission === 'staff' && !isSherpaStaff(actor.role ?? null)) {
    return { ok: false, reason: 'That admin action is not available here.' }
  }

  if (toolName.startsWith('admin.') && !isSherpaStaff(actor.role ?? null)) {
    return { ok: false, reason: 'That admin action is not available here.' }
  }

  return { ok: true, reason: null }
}

export function toolRequiresConfirmation(tool: SherpaToolDefinition | null): boolean {
  return Boolean(tool?.confirmationRequired || tool?.write)
}

/** Ignore IDs that arrived from the model or the chat payload. */
export function trustedShopId(actor: SherpaActor, _claimedShopId?: string | null): string | null {
  return actor.shopId ?? null
}

export function trustedUserId(actor: SherpaActor, _claimedUserId?: string | null): string | null {
  return actor.userId
}
