import { supabase } from '~/lib/supabase/client'

/**
 * Shop-owner identity model (Etsy / Amazon style):
 *
 * - `auth.users` display name → person login name
 * - `profiles.full_name` → person / founder profile name
 * - `shops.shop_name` → public storefront name
 * - `shops.legal_business_name` → legal / registered business name (tax, KYC, invoices)
 *
 * Do not store shop or legal business names on the person profile.
 * Show the owned shop on the founder profile as a separate storefront link.
 */

export type FounderShopSummary = {
  id: string
  shop_name: string
  slug: string | null
  logo_url: string | null
}

export function isFounderProfileRole(role: string | null | undefined): boolean {
  return role === 'V' || role === 'A'
}

/** Active storefront owned by this person (founder), if any. */
export async function fetchFounderShop(
  userId: string,
): Promise<FounderShopSummary | null> {
  const id = userId.trim()
  if (!id) return null

  const { data, error } = await supabase
    .from('shops')
    .select('id, shop_name, slug, logo_url')
    .eq('user_id', id)
    .eq('is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error || !data?.shop_name) return null
  return {
    id: data.id,
    shop_name: data.shop_name,
    slug: data.slug ?? null,
    logo_url: data.logo_url ?? null,
  }
}
