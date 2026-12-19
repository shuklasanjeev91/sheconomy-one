/**
 * Logical SHErpa specialists A01–A40. One conversation; these are routing labels.
 */

import type { AiProduct } from '~/lib/ai/types'

export const SHERPA_FAMILIES = [
  'customer_support',
  'shopping',
  'vendor_support',
  'vendor_growth',
  'community',
  'chat_cowork',
] as const

export type SherpaFamily = (typeof SHERPA_FAMILIES)[number]

export const SHERPA_SPECIALISTS = [
  'A01',
  'A02',
  'A03',
  'A04',
  'A05',
  'A06',
  'A07',
  'A08',
  'A09',
  'A10',
  'A11',
  'A12',
  'A13',
  'A14',
  'A15',
  'A16',
  'A17',
  'A18',
  'A19',
  'A20',
  'A21',
  'A22',
  'A23',
  'A24',
  'A25',
  'A26',
  'A27',
  'A28',
  'A29',
  'A30',
  'A31',
  'A32',
  'A33',
  'A34',
  'A35',
  'A36',
  'A37',
  'A38',
  'A39',
  'A40',
] as const

export type SherpaSpecialistId = (typeof SHERPA_SPECIALISTS)[number]

export type SherpaSpecialist = {
  id: SherpaSpecialistId
  name: string
  focus: string
  family: SherpaFamily
  products: readonly AiProduct[]
  staffOnly?: boolean
}

export const SHERPA_SPECIALIST_META: Record<SherpaSpecialistId, SherpaSpecialist> = {
  A01: { id: 'A01', name: 'Master Orchestrator', focus: 'Coordinate help across SHEconomy', family: 'shopping', products: ['commerce', 'shop', 'community', 'chat', 'class', 'cowork', 'account'] },
  A02: { id: 'A02', name: 'Customer Support', focus: 'Orders, delivery, and account help', family: 'customer_support', products: ['commerce', 'account'] },
  A03: { id: 'A03', name: 'Customer Recommendation', focus: 'Personalized product ideas', family: 'shopping', products: ['commerce'] },
  A04: { id: 'A04', name: 'Shopping Agent', focus: 'Search, compare, and discover products', family: 'shopping', products: ['commerce'] },
  A05: { id: 'A05', name: 'Cart & Checkout', focus: 'Cart, checkout, and saved items', family: 'customer_support', products: ['commerce'] },
  A06: { id: 'A06', name: 'Order Agent', focus: 'Order status and tracking', family: 'customer_support', products: ['commerce', 'account'] },
  A07: { id: 'A07', name: 'Returns & Refunds', focus: 'Returns, refunds, and cancellations', family: 'customer_support', products: ['commerce', 'account'] },
  A08: { id: 'A08', name: 'Vendor Support', focus: 'Shop setup, KYC, and seller help', family: 'vendor_support', products: ['shop'] },
  A09: { id: 'A09', name: 'Vendor Recommendation', focus: 'Business suggestions for sellers', family: 'vendor_growth', products: ['shop'] },
  A10: { id: 'A10', name: 'Shop Builder', focus: 'Create and configure a shop', family: 'vendor_support', products: ['shop', 'commerce'] },
  A11: { id: 'A11', name: 'Shop Designer', focus: 'Shop branding and appearance', family: 'vendor_support', products: ['shop'] },
  A12: { id: 'A12', name: 'Product Listing', focus: 'Create and manage listings', family: 'vendor_support', products: ['shop'] },
  A13: { id: 'A13', name: 'Catalog Management', focus: 'Catalog, categories, and bulk edits', family: 'vendor_support', products: ['shop'] },
  A14: { id: 'A14', name: 'Inventory', focus: 'Stock and inventory', family: 'vendor_support', products: ['shop'] },
  A15: { id: 'A15', name: 'Pricing', focus: 'Pricing and offers', family: 'vendor_growth', products: ['shop'] },
  A16: { id: 'A16', name: 'Vendor Order Management', focus: 'Seller order processing', family: 'vendor_support', products: ['shop'] },
  A17: { id: 'A17', name: 'Shipping', focus: 'Shipping and fulfilment', family: 'vendor_support', products: ['shop'] },
  A18: { id: 'A18', name: 'Marketing', focus: 'Marketing and shop growth', family: 'vendor_growth', products: ['shop'] },
  A19: { id: 'A19', name: 'Promotions', focus: 'Coupons, discounts, and campaigns', family: 'vendor_growth', products: ['shop'] },
  A20: { id: 'A20', name: 'SEO', focus: 'Listing and shop search visibility', family: 'vendor_growth', products: ['shop'] },
  A21: { id: 'A21', name: 'Business Analytics', focus: 'Sales and shop performance', family: 'vendor_growth', products: ['shop'] },
  A22: { id: 'A22', name: 'Finance & Payouts', focus: 'Settlements and payouts', family: 'vendor_support', products: ['shop'] },
  A23: { id: 'A23', name: 'Community', focus: 'Feed, groups, and community help', family: 'community', products: ['community'] },
  A24: { id: 'A24', name: 'Content Creator', focus: 'Posts and community writing', family: 'community', products: ['community'] },
  A25: { id: 'A25', name: 'Networking', focus: 'People, follows, and connections', family: 'community', products: ['community'] },
  A26: { id: 'A26', name: 'Jobs & Career', focus: 'Jobs and career help', family: 'community', products: ['community'] },
  A27: { id: 'A27', name: 'Events', focus: 'Events and meetups', family: 'community', products: ['community'] },
  A28: { id: 'A28', name: 'Chat', focus: 'Messages and conversations', family: 'chat_cowork', products: ['chat'] },
  A29: { id: 'A29', name: 'Translation', focus: 'Language and translation help', family: 'chat_cowork', products: ['commerce', 'community', 'chat', 'class', 'cowork', 'shop', 'account'] },
  A30: { id: 'A30', name: 'Class', focus: 'Course discovery and enrollment', family: 'chat_cowork', products: ['class'] },
  A31: { id: 'A31', name: 'AI Tutor', focus: 'Learning help inside classes', family: 'chat_cowork', products: ['class'] },
  A32: { id: 'A32', name: 'Educator', focus: 'Course creation and teaching', family: 'chat_cowork', products: ['class'] },
  A33: { id: 'A33', name: 'Co-Work', focus: 'Workspace collaboration', family: 'chat_cowork', products: ['cowork'] },
  A34: { id: 'A34', name: 'Meeting', focus: 'Meeting scheduling and assistance', family: 'chat_cowork', products: ['cowork'] },
  A35: { id: 'A35', name: 'Productivity', focus: 'Tasks, reminders, and follow-ups', family: 'chat_cowork', products: ['cowork', 'account'] },
  A36: { id: 'A36', name: 'Account', focus: 'Profile and account settings', family: 'customer_support', products: ['account'] },
  A37: { id: 'A37', name: 'Global Search', focus: 'Search across SHEconomy', family: 'shopping', products: ['commerce', 'community', 'chat', 'class', 'cowork', 'shop', 'account'] },
  A38: { id: 'A38', name: 'Trust & Safety', focus: 'Safety, reports, and moderation help', family: 'customer_support', products: ['commerce', 'community', 'chat', 'class', 'cowork', 'shop', 'account'] },
  A39: { id: 'A39', name: 'Admin', focus: 'Authorized platform administration', family: 'customer_support', products: ['account'], staffOnly: true },
  A40: { id: 'A40', name: 'Workflow Automation', focus: 'Multi-step confirmed workflows', family: 'shopping', products: ['commerce', 'shop', 'community', 'chat', 'class', 'cowork', 'account'] },
}

export function isSherpaSpecialist(value: string | null | undefined): value is SherpaSpecialistId {
  return Boolean(value && value in SHERPA_SPECIALIST_META)
}

export function isSherpaFamily(value: string | null | undefined): value is SherpaFamily {
  return Boolean(value && (SHERPA_FAMILIES as readonly string[]).includes(value))
}

export function specialistForFamily(family: SherpaFamily): SherpaSpecialistId {
  switch (family) {
    case 'customer_support':
      return 'A02'
    case 'vendor_support':
      return 'A08'
    case 'vendor_growth':
      return 'A09'
    case 'community':
      return 'A23'
    case 'chat_cowork':
      return 'A28'
    default:
      return 'A04'
  }
}

type RouteRule = {
  id: SherpaSpecialistId
  test: (lower: string, product: AiProduct, page: string) => boolean
}

const RULES: RouteRule[] = [
  { id: 'A39', test: (lower) => /\b(admin|staff console|moderation queue|ban user)\b/.test(lower) },
  { id: 'A38', test: (lower) => /\b(report|abuse|scam|unsafe|moderat|trust and safety)\b/.test(lower) },
  { id: 'A07', test: (lower) => /\b(refund|return|cancel(?:lation)?|exchange)\b/.test(lower) },
  { id: 'A06', test: (lower, _product, page) => page === 'orders' || /\b(my order|order status|where is my order|track(?:ing)?|shipment|delivery)\b/.test(lower) },
  { id: 'A05', test: (lower, _product, page) => page === 'cart' || /\b(cart|checkout|add to cart|saved for later)\b/.test(lower) },
  { id: 'A10', test: (lower) => /\b(create (?:a |my )?shop|open (?:a |my )?shop|start (?:a |my )?shop|shop builder|new shop)\b/.test(lower) },
  { id: 'A12', test: (lower) => /\b(list (?:a |this |my )?product|create (?:a )?listing|add (?:a )?listing|save (?:a )?draft listing|product draft)\b/.test(lower) },
  { id: 'A14', test: (lower) => /\b(inventory|stock|out of stock|low stock)\b/.test(lower) },
  { id: 'A13', test: (lower) => /\b(catalog|bulk (?:edit|import)|categories)\b/.test(lower) },
  { id: 'A11', test: (lower) => /\b(logo|banner|branding|shop design|shop appearance)\b/.test(lower) },
  { id: 'A22', test: (lower) => /\b(payout|settlement|earnings|wallet payout)\b/.test(lower) },
  { id: 'A16', test: (lower, product) => product === 'shop' && /\b(seller order|fulfill order|vendor order|unfulfilled)\b/.test(lower) },
  { id: 'A17', test: (lower) => /\b(shipping|fulfil+ment|courier|pickup)\b/.test(lower) && /\b(shop|seller|vendor|listing)\b/.test(lower) },
  { id: 'A19', test: (lower) => /\b(coupon|discount|promo(?:tion)?|sale event)\b/.test(lower) },
  { id: 'A15', test: (lower) => /\b(pricing|price strategy|margin)\b/.test(lower) },
  { id: 'A18', test: (lower) => /\b(ads?|advertis|marketing|boost sales|grow (?:my )?shop|conversion)\b/.test(lower) },
  { id: 'A20', test: (lower) => /\b(seo|search ranking|meta title|meta description)\b/.test(lower) },
  { id: 'A21', test: (lower) => /\b(analytics|sales report|shop performance|conversion rate)\b/.test(lower) },
  { id: 'A09', test: (lower, product) => product === 'shop' && /\b(recommend|what should i|grow)\b/.test(lower) },
  { id: 'A08', test: (lower, product) => product === 'shop' || /\b(kyc|manage shop|seller verification|vendor|listing title)\b/.test(lower) },
  { id: 'A26', test: (lower) => /\b(job|jobs|career|hiring|resume)\b/.test(lower) },
  { id: 'A27', test: (lower) => /\b(event|events|meetup|rsvp)\b/.test(lower) },
  { id: 'A25', test: (lower) => /\b(network|connect(?:ion)?s?|follow people|people you may know)\b/.test(lower) },
  { id: 'A24', test: (lower) => /\b(write (?:a )?post|draft (?:a )?post|create (?:a )?post)\b/.test(lower) },
  { id: 'A23', test: (lower, product) => product === 'community' || /\b(post|feed|group|article|community)\b/.test(lower) },
  { id: 'A34', test: (lower) => /\b(meeting|schedule a call|co-work meeting|cowork meeting)\b/.test(lower) },
  { id: 'A35', test: (lower) => /\b(remind(?:er)?|follow[- ]up|to-?do|task list)\b/.test(lower) },
  { id: 'A33', test: (lower, product) => product === 'cowork' || /\b(co-work|cowork|workspace)\b/.test(lower) },
  { id: 'A32', test: (lower) => /\b(create (?:a )?course|teach|educator|publish (?:a )?class)\b/.test(lower) },
  { id: 'A31', test: (lower) => /\b(tutor|explain this lesson|help me learn)\b/.test(lower) },
  { id: 'A30', test: (lower, product) => product === 'class' || /\b(class|course|enroll|lesson)\b/.test(lower) },
  { id: 'A28', test: (lower, product) => product === 'chat' || /\b(chat|message|inbox|dm)\b/.test(lower) },
  { id: 'A29', test: (lower) => /\b(translat|in hindi|in english|language)\b/.test(lower) },
  { id: 'A36', test: (lower, product, page) => product === 'account' || page === 'settings' || /\b(my profile|account settings|change password)\b/.test(lower) },
  { id: 'A03', test: (lower) => /\b(recommend|for me|you might like|similar to)\b/.test(lower) },
  { id: 'A37', test: (lower) => /\b(search (?:across|everything)|find anything)\b/.test(lower) },
  { id: 'A40', test: (lower) => /\b(automate|workflow|every week|schedule this)\b/.test(lower) },
  { id: 'A02', test: (lower) => /\b(help me|customer support|payment failed|wallet|address)\b/.test(lower) },
]

export function routeSherpaSpecialist(
  message: string,
  product: AiProduct,
  contextPage?: string | null,
  options?: { isStaff?: boolean },
): SherpaSpecialist {
  const lower = message.toLowerCase()
  const page = (contextPage ?? '').toLowerCase()

  if (!message.trim()) {
    if (product === 'shop') return SHERPA_SPECIALIST_META.A08
    if (product === 'community') return SHERPA_SPECIALIST_META.A23
    if (product === 'chat') return SHERPA_SPECIALIST_META.A28
    if (product === 'class') return SHERPA_SPECIALIST_META.A30
    if (product === 'cowork') return SHERPA_SPECIALIST_META.A33
    if (product === 'account') return SHERPA_SPECIALIST_META.A36
    if (page === 'orders') return SHERPA_SPECIALIST_META.A06
    if (page === 'cart') return SHERPA_SPECIALIST_META.A05
    return SHERPA_SPECIALIST_META.A04
  }

  for (const rule of RULES) {
    if (!rule.test(lower, product, page)) continue
    const specialist = SHERPA_SPECIALIST_META[rule.id]
    if (specialist.staffOnly && !options?.isStaff) continue
    return specialist
  }

  if (product === 'commerce') return SHERPA_SPECIALIST_META.A04
  if (product === 'shop') return SHERPA_SPECIALIST_META.A08
  return SHERPA_SPECIALIST_META.A01
}
