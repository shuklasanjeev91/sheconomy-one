import { supabase } from '~/lib/supabase/client'

export type ShopTeamRole = 'owner' | 'manager' | 'staff'
export type ShopTeamStatus = 'invited' | 'active' | 'revoked'

export type ShopTeamMember = {
  id: string
  shop_id: string
  user_id: string | null
  invite_email: string | null
  role: ShopTeamRole
  status: ShopTeamStatus
  invited_at: string
  accepted_at: string | null
  full_name: string | null
  username: string | null
  avatar_url: string | null
}

export type ShopTeamInvite = {
  id: string
  shop_id: string
  shop_name: string
  role: ShopTeamRole
  status: ShopTeamStatus
  invited_at: string
  invite_email: string | null
}

export function shopTeamRoleLabel(role: ShopTeamRole): string {
  if (role === 'owner') return 'Founder'
  if (role === 'manager') return 'Manager'
  return 'Staff'
}

export function shopTeamRoleHint(role: ShopTeamRole): string {
  if (role === 'owner') return 'Full control of shop and team'
  if (role === 'manager') return 'Manage shop profile, listings, orders; invite staff'
  return 'Manage listings and orders'
}

export async function listShopMembers(shopId: string): Promise<{
  data: ShopTeamMember[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('shop_list_members', { p_shop_id: shopId })
  if (error) return { data: [], error: error.message }
  return { data: (data as ShopTeamMember[]) ?? [], error: null }
}

export async function inviteShopMember(input: {
  shopId: string
  email: string
  role: Exclude<ShopTeamRole, 'owner'>
}): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('shop_invite_member', {
    p_shop_id: input.shopId,
    p_email: input.email.trim(),
    p_role: input.role,
  })
  if (error) return { id: null, error: friendlyTeamError(error.message) }
  return { id: data as string, error: null }
}

export async function updateShopMemberRole(
  memberId: string,
  role: Exclude<ShopTeamRole, 'owner'>,
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('shop_update_member_role', {
    p_member_id: memberId,
    p_role: role,
  })
  return { error: error ? friendlyTeamError(error.message) : null }
}

export async function removeShopMember(memberId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('shop_remove_member', { p_member_id: memberId })
  return { error: error ? friendlyTeamError(error.message) : null }
}

export async function listMyShopInvites(): Promise<{
  data: ShopTeamInvite[]
  error: string | null
}> {
  const { data, error } = await supabase.rpc('list_my_shop_invites')
  if (error) return { data: [], error: error.message }
  return { data: (data as ShopTeamInvite[]) ?? [], error: null }
}

export async function acceptShopInvite(input?: {
  memberId?: string
  shopId?: string
}): Promise<{ id: string | null; error: string | null }> {
  const { data, error } = await supabase.rpc('shop_accept_invite', {
    p_member_id: input?.memberId ?? null,
    p_shop_id: input?.shopId ?? null,
  })
  if (error) return { id: null, error: friendlyTeamError(error.message) }
  return { id: data as string, error: null }
}

export async function fetchUserShopRole(
  shopId: string,
  userId?: string | null,
): Promise<ShopTeamRole | null> {
  const { data, error } = await supabase.rpc('user_shop_role', {
    p_shop_id: shopId,
    ...(userId ? { p_user_id: userId } : {}),
  })
  if (error || !data) return null
  if (data === 'owner' || data === 'manager' || data === 'staff') return data
  return null
}

export async function fetchManagedShopIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('shop_members')
    .select('shop_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .in('role', ['owner', 'manager', 'staff'])

  if (error || !data) return []
  return [...new Set(data.map((row) => row.shop_id).filter(Boolean))]
}

function friendlyTeamError(message: string): string {
  const key = message.toLowerCase()
  if (key.includes('not_allowed') || key.includes('owner_only')) {
    return 'You do not have permission to manage this team.'
  }
  if (key.includes('invalid_email')) return 'Enter a valid email address.'
  if (key.includes('invalid_role')) return 'Choose manager or staff.'
  if (key.includes('cannot_invite_founder') || key.includes('cannot_remove_founder')) {
    return 'The founder account cannot be changed this way.'
  }
  if (key.includes('managers_invite_staff_only')) {
    return 'Managers can only invite staff.'
  }
  if (key.includes('managers_remove_staff_only')) {
    return 'Managers can only remove staff.'
  }
  if (key.includes('invite_not_found')) return 'No pending shop invite found for your account.'
  if (key.includes('member_not_found')) return 'Team member not found.'
  return message
}
