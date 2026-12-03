/**
 * Shop-owner identity model (Etsy / Amazon style):
 *
 * - `auth.users` display name → person login name
 * - `profiles.full_name` → person / founder profile name
 * - `shops.shop_name` → public storefront name
 * - `shops.legal_business_name` → legal / registered business name (tax, KYC, invoices)
 *
 * Do not store shop or legal business names on the person profile.
 */

export function isFounderProfileRole(role: string | null | undefined): boolean {
  return role === 'V' || role === 'A'
}
