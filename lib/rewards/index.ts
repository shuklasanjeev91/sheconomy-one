import { supabase } from '~/lib/supabase/client'
import { buildAbsoluteUrl } from '~/lib/platform/url'
import { getInviteShareUrl } from '~/lib/referral/invite'

export {
  REWARDS_BRAND,
  REWARDS_HOW_TO_EARN,
} from '~/lib/rewards/copy'

/** Cashback: 1% merchandise, capped at ₹100 per delivered order. */
export const CASHBACK_RATE = 0.01
export const CASHBACK_CAP_INR = 100

/** ShePoints: 10 pts per ₹100 spent on delivered orders. */
export const ORDER_POINTS_PER_HUNDRED = 10

/** Redeem: 100 ShePoints = ₹1; minimum redeem 500 pts. */
export const POINTS_PER_INR = 100
export const MIN_REDEEM_POINTS = 500

export type RewardPointLedgerRow = {
  id: string
  entry_type: string
  points: number
  direction: 'credit' | 'debit'
  balance_after: number | null
  description: string | null
  created_at: string
}

export type RewardsStatus = {
  pointsBalance: number
  lifetimeEarned: number
  lifetimeRedeemed: number
  redeemableInr: number
  ledger: RewardPointLedgerRow[]
}

export function estimateOrderCashback(merchandiseInr: number): number {
  const merch = Math.max(0, Number(merchandiseInr) || 0)
  if (merch < 1) return 0
  return Math.min(Math.round(merch * CASHBACK_RATE * 100) / 100, CASHBACK_CAP_INR)
}

export function estimateOrderShePoints(merchandiseInr: number): number {
  const merch = Math.max(0, Number(merchandiseInr) || 0)
  return Math.floor(merch / 100) * ORDER_POINTS_PER_HUNDRED
}

export function pointsToInr(points: number): number {
  const pts = Math.max(0, Math.floor(Number(points) || 0))
  return Math.floor(pts / POINTS_PER_INR)
}

export function normalizeRedeemPoints(points: number): number {
  const pts = Math.max(0, Math.floor(Number(points) || 0))
  const rounded = Math.floor(pts / POINTS_PER_INR) * POINTS_PER_INR
  return rounded >= MIN_REDEEM_POINTS ? rounded : 0
}

export function getRewardsShareUrl(path = '/rewards'): string {
  const url = buildAbsoluteUrl(path)
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}utm_source=share&utm_campaign=rewards`
}

export function getInviteShareUrlWithRewardsUtm(code: string): string {
  const base = getInviteShareUrl(code)
  const sep = base.includes('?') ? '&' : '?'
  return `${base}${sep}utm_source=share&utm_campaign=rewards`
}

export async function ensureRewardPointsBalance(
  userId: string,
): Promise<{ balance: number; error: string | null }> {
  const { data, error } = await supabase.rpc(
    'reward_points_get_or_create' as never,
    { p_user_id: userId } as never,
  )
  if (error) return { balance: 0, error: error.message }
  const row = data as { balance?: number } | null
  return { balance: Number(row?.balance ?? 0), error: null }
}

export async function fetchRewardsStatus(
  userId: string,
): Promise<RewardsStatus | null> {
  const ensured = await ensureRewardPointsBalance(userId)
  if (ensured.error && ensured.balance === 0) {
    // Table may not exist yet locally — still try selects
  }

  const { data: bal } = await supabase
    .from('reward_point_balances' as never)
    .select('balance, lifetime_earned, lifetime_redeemed')
    .eq('user_id', userId)
    .maybeSingle()

  const balRow = bal as {
    balance?: number
    lifetime_earned?: number
    lifetime_redeemed?: number
  } | null

  const { data: ledger } = await supabase
    .from('reward_point_ledger' as never)
    .select(
      'id, entry_type, points, direction, balance_after, description, created_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(40)

  const pointsBalance = Number(balRow?.balance ?? ensured.balance ?? 0)

  return {
    pointsBalance,
    lifetimeEarned: Number(balRow?.lifetime_earned ?? 0),
    lifetimeRedeemed: Number(balRow?.lifetime_redeemed ?? 0),
    redeemableInr: pointsToInr(pointsBalance),
    ledger: ((ledger ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      entry_type: String(row.entry_type),
      points: Number(row.points),
      direction: row.direction as 'credit' | 'debit',
      balance_after:
        row.balance_after == null ? null : Number(row.balance_after),
      description: (row.description as string | null) ?? null,
      created_at: String(row.created_at),
    })),
  }
}

export async function redeemShePoints(points: number): Promise<{
  ok: boolean
  points?: number
  inr?: number
  pointsBalance?: number
  walletBalance?: number
  error?: string
}> {
  const normalized = normalizeRedeemPoints(points)
  if (!normalized) {
    return {
      ok: false,
      error: `Redeem at least ${MIN_REDEEM_POINTS} ShePoints (100 pts = ₹1).`,
    }
  }

  const { data, error } = await supabase.rpc(
    'reward_points_redeem' as never,
    { p_points: normalized } as never,
  )
  if (error) return { ok: false, error: error.message }

  const result = (data ?? {}) as {
    ok?: boolean
    error?: string
    points?: number
    inr?: number
    points_balance?: number
    wallet_balance?: number
    min?: number
  }

  if (!result.ok) {
    if (result.error === 'min_points') {
      return {
        ok: false,
        error: `Redeem at least ${result.min ?? MIN_REDEEM_POINTS} ShePoints.`,
      }
    }
    if (result.error === 'insufficient_points') {
      return { ok: false, error: 'Not enough ShePoints.' }
    }
    return { ok: false, error: result.error || 'Redeem failed' }
  }

  return {
    ok: true,
    points: result.points,
    inr: result.inr,
    pointsBalance: result.points_balance,
    walletBalance: result.wallet_balance,
  }
}

export async function markClassProgramComplete(programId: string): Promise<{
  ok: boolean
  pointsAwarded?: number
  error?: string
}> {
  const { data, error } = await supabase.rpc(
    'mark_class_program_complete' as never,
    { p_program_id: programId } as never,
  )
  if (error) return { ok: false, error: error.message }
  const result = (data ?? {}) as {
    ok?: boolean
    error?: string
    shepoints?: { ok?: boolean; points?: number; duplicate?: boolean }
  }
  if (!result.ok) return { ok: false, error: result.error || 'Could not mark complete' }
  const pts = result.shepoints
  return {
    ok: true,
    pointsAwarded: pts?.duplicate ? 0 : Number(pts?.points ?? 0),
  }
}

export function shePointsLedgerLabel(entryType: string, direction: string): string {
  switch (entryType) {
    case 'order_earn':
      return 'Order ShePoints'
    case 'cowork_attend':
      return 'Co-Work attendance'
    case 'cowork_host':
      return 'Co-Work host'
    case 'class_complete':
      return 'Class complete'
    case 'community_post':
      return 'Community post'
    case 'connection_accept':
      return 'Connection'
    case 'seller_verified':
      return 'Shop verified'
    case 'redeem':
      return 'Redeemed to wallet'
    case 'clawback':
      return 'Clawback'
    case 'adjustment':
      return 'Adjustment'
    default:
      return direction === 'debit' ? 'Debit' : 'Credit'
  }
}

export async function fetchAdminRewardsKpis(days = 30): Promise<{
  ok: boolean
  error?: string
  days?: number
  cashbackOut?: number
  cashbackClawback?: number
  pointsRedeemInr?: number
  referralOut?: number
  rewardsCashOutNet?: number
  shepointsEarned?: number
  shepointsRedeemed?: number
  inviteAttaches?: number
}> {
  const { data, error } = await supabase.rpc(
    'admin_rewards_kpi_snapshot' as never,
    { p_days: days } as never,
  )
  if (error) return { ok: false, error: error.message }
  const row = (data ?? {}) as Record<string, unknown>
  if (!row.ok) return { ok: false, error: String(row.error || 'forbidden') }
  return {
    ok: true,
    days: Number(row.days ?? days),
    cashbackOut: Number(row.cashback_out ?? 0),
    cashbackClawback: Number(row.cashback_clawback ?? 0),
    pointsRedeemInr: Number(row.points_redeem_inr ?? 0),
    referralOut: Number(row.referral_out ?? 0),
    rewardsCashOutNet: Number(row.rewards_cash_out_net ?? 0),
    shepointsEarned: Number(row.shepoints_earned ?? 0),
    shepointsRedeemed: Number(row.shepoints_redeemed ?? 0),
    inviteAttaches: Number(row.invite_attaches ?? 0),
  }
}

export async function adminAdjustShePoints(input: {
  userId: string
  points: number
  reason?: string
}): Promise<{ ok: boolean; error?: string; balance?: number }> {
  const { data, error } = await supabase.rpc(
    'admin_reward_points_adjust' as never,
    {
      p_user_id: input.userId,
      p_points: input.points,
      p_reason: input.reason ?? null,
    } as never,
  )
  if (error) return { ok: false, error: error.message }
  const result = (data ?? {}) as { ok?: boolean; error?: string; balance?: number }
  if (!result.ok) return { ok: false, error: result.error || 'Adjust failed' }
  return { ok: true, balance: result.balance }
}
