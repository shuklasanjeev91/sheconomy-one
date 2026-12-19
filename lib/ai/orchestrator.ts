/**
 * SHERPA orchestrator — one assistant, 40 logical specialists, six legacy families.
 *
 * The UI stays a single conversation. `family` is sent to `/v1/assist` so the
 * current host and edge function keep working.
 */

import {
  isSherpaFamily,
  isSherpaSpecialist,
  routeSherpaSpecialist,
  SHERPA_FAMILIES,
  SHERPA_SPECIALIST_META,
  SHERPA_SPECIALISTS,
  specialistForFamily,
  type SherpaFamily,
  type SherpaSpecialistId,
} from '~/lib/ai/agents'
import type { AiProduct } from '~/lib/ai/types'

export { SHERPA_FAMILIES, SHERPA_SPECIALISTS, SHERPA_SPECIALIST_META }
export type { SherpaFamily, SherpaSpecialistId }

/** Legacy family IDs kept for `/v1/assist` compatibility. */
export const SHERPA_AGENTS = SHERPA_FAMILIES

export type SherpaAgent = SherpaFamily

export type SherpaRoute = {
  agent: SherpaSpecialistId
  family: SherpaFamily
  label: string
  focus: string
  humanHandoff: boolean
}

export const SHERPA_AGENT_META: Record<SherpaFamily, { label: string; focus: string }> = {
  customer_support: { label: 'Customer Support', focus: 'Orders, refunds, payments' },
  shopping: { label: 'Shopping Agent', focus: 'Search, discovery, recommendations' },
  vendor_support: { label: 'Vendor Support', focus: 'Shop, listings, KYC, payouts' },
  vendor_growth: { label: 'Vendor Growth', focus: 'Sales, marketing, pricing' },
  community: { label: 'Community Agent', focus: 'Posts, jobs, events, network' },
  chat_cowork: { label: 'Chat & Co-Work', focus: 'Messages, meetings, classes' },
}

const HUMAN_HANDOFF =
  /\b(human|real person|live agent|talk to (?:a )?(?:person|human|agent|someone|support)|customer care|support ticket|contact support|human support|speak to (?:support|someone)|need a person)\b/i

export function wantsHumanHandoff(message: string): boolean {
  return HUMAN_HANDOFF.test(message)
}

export function routeSherpaAgent(
  message: string,
  product: AiProduct,
  contextPage?: string | null,
  options?: { isStaff?: boolean },
): SherpaRoute {
  const specialist = routeSherpaSpecialist(message, product, contextPage, options)
  return {
    agent: specialist.id,
    family: specialist.family,
    label: specialist.name,
    focus: specialist.focus,
    humanHandoff: wantsHumanHandoff(message),
  }
}

export function sherpaAgentLabel(agent: string | null | undefined): string {
  if (isSherpaSpecialist(agent)) return SHERPA_SPECIALIST_META[agent].name
  if (isSherpaFamily(agent)) return SHERPA_AGENT_META[agent].label
  return 'SHERPA'
}

export function sherpaFamilyFromAgent(agent: string | null | undefined): SherpaFamily {
  if (isSherpaSpecialist(agent)) return SHERPA_SPECIALIST_META[agent].family
  if (isSherpaFamily(agent)) return agent
  return 'shopping'
}

export function resolveSherpaRoute(
  agent: string | null | undefined,
  fallback: SherpaRoute,
): SherpaRoute {
  if (isSherpaSpecialist(agent)) {
    const specialist = SHERPA_SPECIALIST_META[agent]
    return {
      agent: specialist.id,
      family: specialist.family,
      label: specialist.name,
      focus: specialist.focus,
      humanHandoff: fallback.humanHandoff,
    }
  }
  if (isSherpaFamily(agent)) {
    const specialist = SHERPA_SPECIALIST_META[specialistForFamily(agent)]
    return {
      agent: specialist.id,
      family: agent,
      label: specialist.name,
      focus: specialist.focus,
      humanHandoff: fallback.humanHandoff,
    }
  }
  return fallback
}
