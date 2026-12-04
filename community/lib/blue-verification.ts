import { supabase } from '~/lib/supabase/client'

export const BLUE_VERIFICATION_CATEGORIES = [
  'identity',
  'creator',
  'business',
  'notable',
] as const

export type BlueVerificationCategory = (typeof BLUE_VERIFICATION_CATEGORIES)[number]

export type BlueVerificationStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export type BlueVerificationRequest = {
  id: string
  user_id: string
  status: BlueVerificationStatus
  category: BlueVerificationCategory
  statement: string
  evidence_urls: string[]
  reviewer_id: string | null
  review_note: string | null
  created_at: string
  reviewed_at: string | null
}

export function canApplyForBlueTick(input: {
  isVerified: boolean
  blueVerified: boolean
  profileCompletion: number | null | undefined
  pendingRequest?: BlueVerificationRequest | null
}): { ok: boolean; reason: string | null } {
  if (input.blueVerified) return { ok: false, reason: 'Already verified' }
  if (input.pendingRequest?.status === 'pending') {
    return { ok: false, reason: 'Request pending review' }
  }
  if (!input.isVerified) {
    return { ok: false, reason: 'Complete human verification first' }
  }
  if ((input.profileCompletion ?? 0) < 40) {
    return { ok: false, reason: 'Complete your profile before applying' }
  }
  return { ok: true, reason: null }
}

function mapRequest(row: Record<string, unknown>): BlueVerificationRequest {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    status: row.status as BlueVerificationStatus,
    category: row.category as BlueVerificationCategory,
    statement: String(row.statement ?? ''),
    evidence_urls: Array.isArray(row.evidence_urls)
      ? row.evidence_urls.map(String)
      : [],
    reviewer_id: row.reviewer_id ? String(row.reviewer_id) : null,
    review_note: row.review_note ? String(row.review_note) : null,
    created_at: String(row.created_at),
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
  }
}

export async function fetchLatestBlueVerificationRequest(
  userId: string,
): Promise<{ data: BlueVerificationRequest | null; error: string | null }> {
  const { data, error } = await supabase
    .from('profile_blue_verification_requests')
    .select(
      'id, user_id, status, category, statement, evidence_urls, reviewer_id, review_note, created_at, reviewed_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) return { data: null, error: error.message }
  if (!data) return { data: null, error: null }
  return { data: mapRequest(data as Record<string, unknown>), error: null }
}

export async function submitBlueVerificationRequest(input: {
  category: BlueVerificationCategory
  statement: string
  evidenceUrls?: string[]
}): Promise<{ data: BlueVerificationRequest | null; error: string | null }> {
  const { data, error } = await supabase.rpc('submit_blue_verification_request', {
    p_category: input.category,
    p_statement: input.statement.trim(),
    p_evidence_urls: input.evidenceUrls?.filter(Boolean) ?? [],
  })

  if (error) return { data: null, error: error.message }
  return { data: mapRequest(data as Record<string, unknown>), error: null }
}

export async function cancelBlueVerificationRequest(
  requestId: string,
): Promise<{ data: BlueVerificationRequest | null; error: string | null }> {
  const { data, error } = await supabase.rpc('cancel_blue_verification_request', {
    p_request_id: requestId,
  })

  if (error) return { data: null, error: error.message }
  return { data: mapRequest(data as Record<string, unknown>), error: null }
}

export async function adminSetProfileBlueVerified(input: {
  userId: string
  verified: boolean
  note?: string | null
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('admin_set_profile_blue_verified', {
    p_user_id: input.userId,
    p_verified: input.verified,
    p_note: input.note ?? null,
  })
  return { error: error?.message ?? null }
}

export async function adminReviewBlueVerificationRequest(input: {
  requestId: string
  approve: boolean
  note?: string | null
}): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('admin_review_blue_verification_request', {
    p_request_id: input.requestId,
    p_approve: input.approve,
    p_note: input.note ?? null,
  })
  return { error: error?.message ?? null }
}

export async function fetchPendingBlueVerificationRequests(): Promise<{
  items: Array<BlueVerificationRequest & { full_name: string | null; username: string | null }>
  error: string | null
}> {
  const { data, error } = await supabase
    .from('profile_blue_verification_requests')
    .select(
      'id, user_id, status, category, statement, evidence_urls, reviewer_id, review_note, created_at, reviewed_at, profiles!profile_blue_verification_requests_user_id_fkey(full_name, username)',
    )
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) return { items: [], error: error.message }

  const items = (data ?? []).map((row) => {
    const mapped = mapRequest(row as Record<string, unknown>)
    const profile = (row as { profiles?: { full_name?: string | null; username?: string | null } | null })
      .profiles
    return {
      ...mapped,
      full_name: profile?.full_name ?? null,
      username: profile?.username ?? null,
    }
  })

  return { items, error: null }
}
