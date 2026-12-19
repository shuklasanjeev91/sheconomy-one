import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PRODUCTS = ['commerce', 'community', 'chat', 'class', 'cowork', 'shop', 'account'] as const
type AiProduct = (typeof PRODUCTS)[number]

type AssistBody = {
  action?: string
  product?: string
  contextPage?: string
  context?: Record<string, unknown>
  sessionId?: string | null
  message?: string
  suggestionId?: string
  helpful?: boolean
  /** Preferred language code from Region Preferences (e.g. hi, ta, es). */
  language?: string
  locale?: string
}

type DeepLink = { label: string; href: string }

type ChatMessageRow = {
  role: string
  content: string
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function normalizeProduct(value: unknown): AiProduct {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if ((PRODUCTS as readonly string[]).includes(raw)) return raw as AiProduct
  return 'commerce'
}

function helpHref(product: AiProduct) {
  return `/help?product=${encodeURIComponent(product)}`
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  mr: 'Marathi',
  gu: 'Gujarati',
  kn: 'Kannada',
  ml: 'Malayalam',
  pa: 'Punjabi',
  ur: 'Urdu',
  or: 'Odia',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  ar: 'Arabic',
  zh: 'Chinese',
  ja: 'Japanese',
  ko: 'Korean',
  it: 'Italian',
  nl: 'Dutch',
}

function baseLang(code: unknown): string {
  const raw = typeof code === 'string' ? code.trim().toLowerCase() : ''
  if (!raw) return 'en'
  return raw.split('-')[0] || 'en'
}

function preferredLanguageFromContext(context: Record<string, unknown>, body?: AssistBody): string {
  for (const key of ['preferred_language', 'language', 'lang'] as const) {
    const value = context[key]
    if (typeof value === 'string' && value.trim()) return baseLang(value)
  }
  if (body && typeof (body as { language?: unknown }).language === 'string') {
    return baseLang((body as { language?: string }).language)
  }
  if (typeof context.locale === 'string' && context.locale.trim()) return baseLang(context.locale)
  return 'en'
}

function languageLabelFromContext(context: Record<string, unknown>, code: string): string {
  const label = context.language_label
  if (typeof label === 'string' && label.trim()) return label.trim()
  return LANGUAGE_NAMES[code] ?? code.toUpperCase()
}

/** Train SHERPA to answer in the member's preferred language across the app. */
function languageDirective(context: Record<string, unknown>, body?: AssistBody): string {
  const lang = preferredLanguageFromContext(context, body)
  const label = languageLabelFromContext(context, lang)
  const lines = [
    `Member preferred language: ${label} (code: ${lang}).`,
    `ALWAYS reply in ${label}. Understand the user in any language they write, then answer in ${label}.`,
    'Keep in-app path strings unchanged (e.g. /search, /orders, /help, /co-work/schedule).',
    'Translate natural-language button labels and explanations into the preferred language.',
    'Do not mix English into the reply unless the preferred language is English or the user asked for English.',
  ]
  if (lang !== 'en') {
    lines.push(
      'If grounding facts or help articles arrive in English, rewrite the answer fully in the preferred language — do not paste English paragraphs.',
    )
  }
  return lines.join('\n')
}

/** In-product training playbooks injected into the system prompt + grounded replies. */
function productPlaybook(product: AiProduct): string {
  switch (product) {
    case 'commerce':
      return [
        'Marketplace playbook:',
        '- Buy flow: search (/search?q=) → listing → add to cart → /cart → /checkout → /orders.',
        '- Browse: /shops, /category/{slug}, /browse/{kind}; favorites /favorites; wishlist share /w/{token}.',
        '- Account commerce: /addresses, /payment-methods, /wallet, /following.',
        '- Orders at /orders; returns from order details when policy allows.',
        '- Policies: /legal/shipping, /legal/payment, /legal/returns, /legal/about, /legal/terms, /legal/privacy, /legal/cookies, /legal/ads.',
        '- Payment failed: retry via /payment/failure or order; other methods at /payment-methods.',
        '- Offers/coupons apply in cart; delivery estimates appear at checkout.',
        '- Never invent prices or stock — only use grounding listing matches.',
      ].join('\n')
    case 'community':
      return [
        'Community playbook:',
        '- Feed: /community and /community/create; saved /community/saved.',
        '- Network: /community/network and /community/people.',
        '- Jobs: /community/jobs (create /community/jobs/create).',
        '- Groups /community/groups; events /community/events; companies /community/companies.',
        '- Stories /community/stories; boost via /community/ads.',
        '- Analytics: /community/analytics.',
        'Create-post drafting (trained):',
        '- Expand short instructions into a ready-to-publish post (2–4 short paragraphs).',
        '- Never echo the instruction; warm professional tone; at most 2 hashtags; no markdown fences.',
      ].join('\n')
    case 'shop':
      return [
        'Manage shop playbook:',
        '- Hub /vendor/myshop; create shop /create-my-shop after verification.',
        '- Catalog: /vendor/products, /vendor/create-listing, /vendor/bundles.',
        '- Orders /vendor/orders; delivery /vendor/delivery.',
        '- Growth: /vendor/analytics, /vendor/customers, /vendor/reviews, /vendor/ads, /vendor/discounts.',
        '- Money: /vendor/wallet; payouts /vendor/settings?section=payments; KYC ?section=verification.',
        '- Policies via /vendor/settings?section={warehouse|shipping|returns|general}.',
        '- Seller help: /help/seller.',
        '- Visibility: inactive, zero stock, or incomplete listings may be hidden from browse.',
      ].join('\n')
    case 'chat':
      return [
        'Chat playbook:',
        '- Inbox /chat; groups /chat/groups; calls /chat/calls.',
        '- Start audio/video at /chat/call/{code}?type=audio|video.',
        '- Mute / leave / report from the conversation header menu.',
        '- Media may fail on size/network — retry or compress.',
      ].join('\n')
    case 'class':
      return [
        'Class playbook:',
        '- Browse /class → /class/{slug} → enroll → watch lessons.',
        '- Tabs: /class/video, /class/audio, /class/playlists.',
        '- Playback issues: refresh, check connection, try another browser/device, re-open lesson.',
        '- Class alerts: /settings/class. Certificates depend on the program details page.',
      ].join('\n')
    case 'cowork':
      return [
        'Co-Work playbook (support-trained):',
        '- Schedule /co-work/schedule (Create with AI accepts natural language).',
        '- Instant host from /co-work; join /co-work/join; meetings list /co-work/meetings.',
        '- Live /co-work/meeting/{code}/live; recordings /co-work/recording/{token}.',
        '- Co-Work chat /co-work/chat (separate from /chat).',
        '- AV blocked: grant permissions, refresh, try another browser/device/headset.',
        '- Never invent meeting codes or times missing from grounding facts.',
        '- When asked to schedule, guide to /co-work/schedule with a concrete draft — do not only say “no upcoming meetings”.',
      ].join('\n')
    default:
      return [
        'Account playbook:',
        '- Settings /settings and /settings/{account|security|notifications|privacy|about|…}.',
        '- Onboarding: /auth/sign-in → /auth/complete-profile; selling → /create-my-shop.',
        '- Buyer tools: /favorites, /addresses, /payment-methods, /wallet, /orders.',
        '- Help /help and /help/seller; alerts /notifications; blog /blog.',
      ].join('\n')
  }
}

type Intent =
  | 'shop_buy'
  | 'orders'
  | 'returns'
  | 'cart'
  | 'favorites'
  | 'addresses'
  | 'wallet_buyer'
  | 'payment_failed'
  | 'seller'
  | 'community_network'
  | 'community_jobs'
  | 'community_post'
  | 'community_events'
  | 'community_groups'
  | 'community_pages'
  | 'community_stories'
  | 'community_analytics'
  | 'community_articles'
  | 'following_shops'
  | 'group_order'
  | 'try_on'
  | 'contacts_invite'
  | 'product_info'
  | 'chat'
  | 'chat_calls'
  | 'class'
  | 'class_media'
  | 'cowork'
  | 'settings'
  | 'onboarding'
  | 'legal'
  | 'general'

function detectIntent(product: AiProduct, message: string): Intent {
  const lower = message.toLowerCase()
  // Seller / KYC / create shop before shopping.
  if (
    /\b(seller wallet|vendor wallet|seller payouts?|seller kyc|manage shop|create (?:a |my )?shop|open a shop|sellerlanding|seller dashboard|shop ads?|create (?:an? )?(?:shop )?ad|vendor\/ads|run (?:an? )?ad|seller discounts?|kyc|seller verification|vendor verification)\b/.test(
      lower,
    )
  ) {
    return 'seller'
  }
  if (
    /\b(manage shop|seller wallet|vendor|low stock|payout|inventory|listing title|fulfill|ship order|boost sales|create listing|verification|seller ads?|bundles?|seller (?:orders?|reviews?|customers?|delivery|analytics))\b/.test(
      lower,
    ) ||
    (product === 'shop' && /\b(stock|listing|order|policy|payout|sales|wallet|ads?|kyc)\b/.test(lower))
  ) {
    return 'seller'
  }
  // App navigation BEFORE shopping ("find jobs/events" must not become product search).
  if (/\b(job|jobs|hiring|open to work|job board)\b/.test(lower) || (product === 'community' && lower.includes('job'))) {
    return 'community_jobs'
  }
  if (
    /\b(events?|rsvp|meetup)\b/.test(lower) &&
    (product === 'community' ||
      /\b(community|attend|host an? event|find (?:an? )?events?)\b/.test(lower) ||
      /\b(find|browse|create|host).{0,24}\bevents?\b/.test(lower))
  ) {
    return 'community_events'
  }
  if (
    /\b(groups?|community group)\b/.test(lower) &&
    (product === 'community' || /\bcommunity\b/.test(lower) || /\b(join|browse|create).{0,20}\bgroup/.test(lower))
  ) {
    return 'community_groups'
  }
  if (/\b(compan(?:y|ies)|company page)\b/.test(lower) && (product === 'community' || /\bcommunity\b/.test(lower))) {
    return 'community_pages'
  }
  if (/\b(community analytics|post analytics|content analytics)\b/.test(lower)) return 'community_analytics'
  if (/\b(stor(?:y|ies)|boost (?:a )?post|boost (?:post|ad)|community ads?)\b/.test(lower)) return 'community_stories'
  if (
    /\b(articles?|community article)\b/.test(lower) &&
    (product === 'community' || /\bcommunity\b/.test(lower) || /\b(read|open|browse)\b/.test(lower))
  ) {
    return 'community_articles'
  }
  if (/\b(followed shops?|shops? i follow|following shops?)\b/.test(lower) || (/\bfollowing\b/.test(lower) && /\bshops?\b/.test(lower))) {
    return 'following_shops'
  }
  if (/\b(group (?:order|checkout)|shared (?:cart|order))\b/.test(lower)) return 'group_order'
  if (/\b(try[\s-]?on|view in (?:my |your )?room|room preview|virtual try)\b/.test(lower)) return 'try_on'
  if (/\b(import contacts?|invite (?:link|friends?|code)|qr (?:sign[\s-]?in|approve|login))\b/.test(lower)) {
    return 'contacts_invite'
  }
  if (
    /\b(meetings? list|my meetings|\/co-work\/meetings|upcoming meetings|co-work chat)\b/.test(lower) ||
    (product === 'cowork' && /\b(meetings?|chat)\b/.test(lower) && !/\bschedule\b/.test(lower))
  ) {
    return 'cowork'
  }
  if (
    /\b(class\s*(?:video|audio|playlists?)|playlists?|class\/video|class\/audio|where (?:is|are) class)\b/.test(lower) ||
    (product === 'class' && /\b(video|audio|playlist)\b/.test(lower))
  ) {
    return 'class_media'
  }
  if (product === 'class' || /\b(class|enroll|course|lesson|playback|certificate|program)\b/.test(lower)) {
    return 'class'
  }
  if (product === 'cowork' || /\b(meeting|co-work|cowork|camera|mic|microphone|host|schedule|session|sync)\b/.test(lower)) {
    return 'cowork'
  }
  if (/\b((audio|video)\s*call|start a call|call history)\b/.test(lower) || (product === 'chat' && /\bcalls?\b/.test(lower))) {
    return 'chat_calls'
  }
  if (product === 'chat' || /\b(chat|message|mute|dm|group chat|read receipt|disappearing)\b/.test(lower)) {
    return 'chat'
  }
  if (
    /\b(connect|connection|network|intro|introduction|follow(?:ers)?)\b/.test(lower) ||
    (product === 'community' && /\b(people|network)\b/.test(lower))
  ) {
    return 'community_network'
  }
  if (
    /\b(post|hashtag|feed|engage|comment|reaction)\b/.test(lower) ||
    (product === 'community' && /\b(write|share|topic)\b/.test(lower))
  ) {
    return 'community_post'
  }
  if (/\b(onboard|sign[\s-]?up|sign[\s-]?in|complete profile|welcome tour)\b/.test(lower)) return 'onboarding'
  if (/\b(legal|privacy policy|terms of use|cookies|interest-based ads|shipping (?:and|&) exchange|return (?:and|&) refund)\b/.test(lower)) {
    return 'legal'
  }
  if (/\b(settings?|notification(?:s)?|password|profile|payment methods?|appearance|security settings?)\b/.test(lower)) {
    return 'settings'
  }
  if (/\b(return|refund|exchange)\b/.test(lower)) return 'returns'
  if (/\b(favorites?|wishlist|saved (?:items?|listings?))\b/.test(lower)) return 'favorites'
  if (/\b(addresses?|shipping address|delivery address)\b/.test(lower)) return 'addresses'
  if (/\b(buyer wallet|my wallet|wallet balance)\b/.test(lower) && !/\b(seller|vendor|payout)\b/.test(lower)) {
    return 'wallet_buyer'
  }
  if (/\b(payment failed|pay(?:ment)? (?:failed|failure|declined)|razorpay|payu)\b/.test(lower)) {
    return 'payment_failed'
  }
  if (/\b(add to cart|buy (?:this|it|now)|purchase (?:this|it))\b/.test(lower)) return 'product_info'
  if (/\b(cart|checkout|coupon|offer|discount)\b/.test(lower) && !/\b(vendor|seller|manage shop)\b/.test(lower)) {
    return 'cart'
  }
  if (
    /\b(orders?|tracking|track|delivery|shipment|shipping)\b/.test(lower) &&
    !/\b(buy|purchase|looking for|want to buy|seller|vendor|manage shop)\b/.test(lower)
  ) {
    return 'orders'
  }
  // Shopping last — after every app-surface intent.
  if (extractShoppingQuery(message)) return 'shop_buy'
  return 'general'
}

type SherpaAgent =
  | 'customer_support'
  | 'shopping'
  | 'vendor_support'
  | 'vendor_growth'
  | 'community'
  | 'chat_cowork'

const SHERPA_AGENT_META: Record<SherpaAgent, { label: string; focus: string }> = {
  customer_support: { label: 'Customer Support', focus: 'Orders, refunds, payments' },
  shopping: { label: 'Shopping Agent', focus: 'Search, discovery, recommendations' },
  vendor_support: { label: 'Vendor Support', focus: 'Shop, listings, KYC, payouts' },
  vendor_growth: { label: 'Vendor Growth', focus: 'Sales, marketing, pricing' },
  community: { label: 'Community Agent', focus: 'Posts, jobs, events, network' },
  chat_cowork: { label: 'Chat & Co-Work', focus: 'Messages, meetings, classes' },
}

function wantsHumanHandoff(message: string): boolean {
  return /\b(human|real person|live agent|talk to (?:a )?(?:person|human|agent|someone|support)|customer care|support ticket|contact support|human support|speak to (?:support|someone)|need a person)\b/i.test(
    message,
  )
}

function isSherpaAgent(value: unknown): value is SherpaAgent {
  return (
    value === 'customer_support' ||
    value === 'shopping' ||
    value === 'vendor_support' ||
    value === 'vendor_growth' ||
    value === 'community' ||
    value === 'chat_cowork'
  )
}

function routeSherpaAgent(intent: Intent, product: AiProduct, message: string): SherpaAgent {
  const lower = message.toLowerCase()
  if (
    (intent === 'seller' || product === 'shop') &&
    /\b(ads?|advertis|marketing|promo(?:te|tion)?|discount|coupon|pricing|boost sales|grow|conversion)\b/.test(
      lower,
    )
  ) {
    return 'vendor_growth'
  }
  if (intent === 'seller') return 'vendor_support'
  return routeSherpaAgentFromIntent(intent, product)
}

function routeSherpaAgentFromIntent(intent: Intent, product: AiProduct): SherpaAgent {
  if (
    intent === 'orders' ||
    intent === 'returns' ||
    intent === 'cart' ||
    intent === 'favorites' ||
    intent === 'addresses' ||
    intent === 'wallet_buyer' ||
    intent === 'payment_failed'
  ) {
    return 'customer_support'
  }
  if (
    intent === 'shop_buy' ||
    intent === 'product_info' ||
    intent === 'following_shops' ||
    intent === 'group_order' ||
    intent === 'try_on'
  ) {
    return 'shopping'
  }
  if (intent === 'seller') return 'vendor_support'
  if (
    intent === 'community_network' ||
    intent === 'community_jobs' ||
    intent === 'community_post' ||
    intent === 'community_events' ||
    intent === 'community_groups' ||
    intent === 'community_pages' ||
    intent === 'community_stories' ||
    intent === 'community_analytics' ||
    intent === 'community_articles'
  ) {
    return 'community'
  }
  if (
    intent === 'chat' ||
    intent === 'chat_calls' ||
    intent === 'class' ||
    intent === 'class_media' ||
    intent === 'cowork'
  ) {
    return 'chat_cowork'
  }
  if (product === 'shop') return 'vendor_support'
  if (product === 'community') return 'community'
  if (product === 'chat' || product === 'class' || product === 'cowork') return 'chat_cowork'
  if (product === 'account') return 'customer_support'
  return 'shopping'
}

function listingIdsFromFacts(facts: string[]): string[] {
  const matchFact = facts.find((f) => f.startsWith('Matching marketplace listings:'))
  if (!matchFact) return []
  const ids: string[] = []
  for (const part of matchFact.replace(/^Matching marketplace listings:\s*/, '').split(';')) {
    const id = part.match(/\bid[=:]?\s*([0-9a-f-]{8,})/i)?.[1]
    if (id) ids.push(id)
  }
  return ids.slice(0, 4)
}

function resolveEffectiveProduct(product: AiProduct, intent: Intent, shoppingQuery: string | null): AiProduct {
  if (
    shoppingQuery ||
    intent === 'shop_buy' ||
    intent === 'orders' ||
    intent === 'returns' ||
    intent === 'cart' ||
    intent === 'favorites' ||
    intent === 'addresses' ||
    intent === 'wallet_buyer' ||
    intent === 'payment_failed' ||
    intent === 'product_info' ||
    intent === 'following_shops' ||
    intent === 'group_order' ||
    intent === 'try_on'
  ) {
    return 'commerce'
  }
  if (intent === 'seller') return 'shop'
  if (
    intent === 'community_network' ||
    intent === 'community_jobs' ||
    intent === 'community_post' ||
    intent === 'community_events' ||
    intent === 'community_groups' ||
    intent === 'community_pages' ||
    intent === 'community_stories' ||
    intent === 'community_analytics' ||
    intent === 'community_articles'
  ) {
    return 'community'
  }
  if (intent === 'chat' || intent === 'chat_calls') return 'chat'
  if (intent === 'class' || intent === 'class_media') return 'class'
  if (intent === 'cowork') return 'cowork'
  if (intent === 'settings' || intent === 'onboarding' || intent === 'legal' || intent === 'contacts_invite') {
    return 'account'
  }
  return product
}

function productDeepLinks(product: AiProduct, searchQuery?: string | null): DeepLink[] {
  switch (product) {
    case 'commerce':
      return [
        ...(searchQuery
          ? [{ label: `Search “${searchQuery}”`, href: `/search?q=${encodeURIComponent(searchQuery)}` }]
          : [{ label: 'Marketplace', href: '/' }]),
        { label: 'Orders', href: '/orders' },
        { label: 'Cart', href: '/cart' },
        { label: 'Favorites', href: '/favorites' },
        { label: 'Following', href: '/following' },
        { label: 'Wallet', href: '/wallet' },
        { label: 'Help Center', href: helpHref(product) },
      ]
    case 'community':
      return [
        { label: 'Feed', href: '/community' },
        { label: 'Network', href: '/community/network' },
        { label: 'Jobs', href: '/community/jobs' },
        { label: 'Events', href: '/community/events' },
        { label: 'Groups', href: '/community/groups' },
        { label: 'Analytics', href: '/community/analytics' },
        { label: 'Help Center', href: helpHref(product) },
      ]
    case 'chat':
      return [
        { label: 'Messages', href: '/chat' },
        { label: 'Groups', href: '/chat/groups' },
        { label: 'Calls', href: '/chat/calls' },
        { label: 'Help Center', href: helpHref(product) },
      ]
    case 'class':
      return [
        { label: 'Classes', href: '/class' },
        { label: 'Video', href: '/class/video' },
        { label: 'Playlists', href: '/class/playlists' },
        { label: 'Help Center', href: helpHref(product) },
      ]
    case 'cowork':
      return [
        { label: 'Schedule meeting', href: '/co-work/schedule' },
        { label: 'Co-Work home', href: '/co-work' },
        { label: 'Join with code', href: '/co-work/join' },
        { label: 'Meetings', href: '/co-work/meetings' },
        { label: 'Help Center', href: helpHref(product) },
      ]
    case 'shop':
      return [
        { label: 'My shop', href: '/vendor/myshop' },
        { label: 'Listings', href: '/vendor/products' },
        { label: 'Seller orders', href: '/vendor/orders' },
        { label: 'Seller wallet', href: '/vendor/wallet' },
        { label: 'Seller help', href: '/help/seller' },
      ]
    default:
      return [
        { label: 'Settings', href: '/settings' },
        { label: 'Favorites', href: '/favorites' },
        { label: 'Addresses', href: '/addresses' },
        { label: 'Help Center', href: '/help' },
      ]
  }
}

async function loadSuggestions(
  supabase: SupabaseClient,
  product: AiProduct,
  contextPage?: string,
) {
  let query = supabase
    .from('smart_suggestions')
    .select(
      'id, product, context_page, suggestion_text, suggestion_action, icon_name, priority, usage_count, success_rate',
    )
    .eq('is_active', true)
    .eq('product', product)
    .order('priority', { ascending: true })
    .limit(12)

  if (contextPage) {
    query = query.or(`context_page.eq.${contextPage},context_page.is.null`)
  }

  const { data, error } = await query
  if (error) throw error

  const rows = data ?? []
  // Prefer exact context_page matches, then fall back to any for the product.
  const exact = contextPage ? rows.filter((r) => r.context_page === contextPage) : []
  const pool = exact.length >= 3 ? exact : rows
  return pool.slice(0, 8)
}

const SHOPPING_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'i',
  'im',
  "i'm",
  'me',
  'my',
  'to',
  'for',
  'of',
  'in',
  'on',
  'with',
  'and',
  'or',
  'please',
  'want',
  'wanna',
  'need',
  'looking',
  'find',
  'buy',
  'purchase',
  'get',
  'show',
  'search',
  'shop',
  'shopping',
  'some',
  'any',
  'can',
  'you',
  'help',
  'how',
  'do',
  'does',
  'is',
  'are',
  'what',
  'where',
  'recommend',
  'suggest',
  'like',
  'from',
  'here',
  'there',
  'sheconomy',
])

/** Pull a marketplace search phrase from natural language ("want to buy tshirt" → "tshirt"). */
function extractShoppingQuery(message: string): string | null {
  const lower = message.toLowerCase().trim()
  // App surfaces are not marketplace product queries.
  if (
    /\b(community events?|community groups?|company pages?|stories?|playlists?|video call|audio call|co-?work meetings?|seller wallet|shop ads?|favorites?|wishlist|onboard|privacy policy|terms of use|jobs?|hiring|open to work|class\s*(?:video|audio|playlists?)|kyc|seller verification|try[\s-]?on|followed shops?|group (?:order|checkout)|import contacts?|invite (?:link|code)|community analytics|hashtags?)\b/.test(
      lower,
    )
  ) {
    return null
  }
  if (/\b(find|browse|open|where(?:'s| is| are)?)\s+(jobs?|events?|groups?|classes?|meetings?)\b/.test(lower)) {
    return null
  }
  const buyIntent =
    /\b(buy|purchase|shop\s+for|looking\s+for|find|need|want|wanna|get|search|recommend|suggest)\b/.test(
      lower,
    ) || /\b(t[\s-]?shirts?|sarees?|kurti|jeans|dress|dresses|shoes?|bags?)\b/.test(lower)

  if (!buyIntent) return null

  // Prefer text after buy/find/need verbs.
  const afterVerb =
    lower.match(
      /\b(?:buy|purchase|shop\s+for|looking\s+for|find|need|want|wanna|get|search(?:\s+for)?|recommend|suggest)\s+(.+)$/i,
    )?.[1] ?? lower

  const tokens = afterVerb
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !SHOPPING_STOP_WORDS.has(t))

  if (!tokens.length) return null
  return tokens.slice(0, 6).join(' ')
}

function expandSearchTerms(query: string): string[] {
  const q = query.toLowerCase().trim()
  const terms = new Set<string>([q])
  const compact = q.replace(/[\s-]+/g, '')
  terms.add(compact)

  if (compact.includes('tshirt') || /\bt[\s-]?shirts?\b/.test(q) || compact === 'tee') {
    ;['tshirt', 't-shirt', 't shirts', 'tee', 'tees', 'tshirts'].forEach((t) => terms.add(t))
  }
  if (compact.includes('saree') || compact.includes('sari')) {
    ;['saree', 'sari', 'sarees'].forEach((t) => terms.add(t))
  }
  if (compact.includes('kurti')) terms.add('kurti')
  if (compact.includes('jeans')) terms.add('jeans')

  return [...terms].filter(Boolean).slice(0, 8)
}

type ListingSearchRow = {
  id: string
  title: string
  slug: string
  price: number | string | null
  currency?: string | null
  listing_metadata?: unknown
}

function listingSellingPrice(row: {
  price?: number | string | null
  listing_metadata?: unknown
}): number | null {
  const price = Number(row.price)
  if (!Number.isFinite(price)) return null
  const meta =
    row.listing_metadata && typeof row.listing_metadata === 'object'
      ? (row.listing_metadata as Record<string, unknown>)
      : {}
  const sale = Number(meta.sale_price)
  const startsAt = String(meta.sale_start_at ?? '').trim()
  const endsAt = String(meta.sale_end_at ?? '').trim()
  if (!Number.isFinite(sale) || sale < 0 || sale >= price) return price
  const now = Date.now()
  const start = startsAt ? Date.parse(startsAt) : null
  const end = endsAt ? Date.parse(endsAt) : null
  if (start != null && Number.isNaN(start)) return price
  if (end != null && Number.isNaN(end)) return price
  if (start == null && end == null) return price
  if (start != null && now < start) return price
  if (end != null && now > end) return price
  return sale
}

function listingPriceFact(row: ListingSearchRow): string {
  const amount = listingSellingPrice(row)
  const currency = (row.currency || 'INR').toUpperCase()
  if (amount == null) return 'price —'
  return `${currency} ${amount}`
}

async function searchListingsForQuery(
  service: SupabaseClient,
  query: string,
  options?: {
    limit?: number
    minPrice?: number | null
    maxPrice?: number | null
    listingType?: string | null
  },
): Promise<ListingSearchRow[]> {
  const trimmed = query.trim()
  if (!trimmed) return []
  const limit = options?.limit ?? 8

  const { data: rpcRows, error: rpcError } = await service.rpc('search_listings', {
    p_search_term: trimmed,
    p_limit: limit,
    p_offset: 0,
    p_listing_type: options?.listingType ?? null,
    p_min_price: options?.minPrice ?? null,
    p_max_price: options?.maxPrice ?? null,
  })

  if (!rpcError && Array.isArray(rpcRows) && rpcRows.length) {
    const ids = rpcRows
      .map((row: { id?: string }) => (typeof row?.id === 'string' ? row.id : ''))
      .filter(Boolean)
    if (ids.length) {
      const { data: listings } = await service
        .from('listings')
        .select('id, title, slug, price, currency, listing_metadata')
        .in('id', ids)
        .eq('is_active', true)
      const byId = new Map((listings ?? []).map((row) => [row.id, row]))
      return ids
        .map((id) => byId.get(id))
        .filter((row): row is ListingSearchRow => Boolean(row?.slug && row?.title))
    }
  }

  // Fallback: title ilike across expanded terms (legacy chat path).
  const terms = expandSearchTerms(trimmed)
  if (!terms.length) return []

  const orFilter = terms.map((t) => `title.ilike.%${t.replace(/[%_,]/g, '')}%`).join(',')
  const { data, error } = await service
    .from('listings')
    .select('id, title, slug, price, currency, listing_metadata')
    .eq('is_active', true)
    .or(orFilter)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('listing search error:', error.message)
    return []
  }
  return (data ?? []).filter((row) => row.slug && row.title)
}

async function buildGrounding(
  service: SupabaseClient,
  userId: string,
  product: AiProduct,
  context: Record<string, unknown>,
  message?: string,
) {
  const facts: string[] = [`Caller product context: ${product}`]
  if (context.listing_id) facts.push(`Current listing id: ${String(context.listing_id)}`)
  if (context.listing_title) facts.push(`Current listing title: ${String(context.listing_title)}`)
  const listingPriceLabel =
    typeof context.listing_price_label === 'string' ? context.listing_price_label.trim() : ''
  if (listingPriceLabel) {
    facts.push(`Current listing price shown to the shopper: ${listingPriceLabel}`)
  } else if (context.listing_price != null && context.listing_price !== '') {
    facts.push(
      `Current listing price shown to the shopper: ${String(context.listing_price)} ${String(context.listing_currency ?? 'INR')}`,
    )
  }
  if (context.shop_id) facts.push(`Current shop id: ${String(context.shop_id)}`)
  if (context.meeting_id) facts.push(`Current meeting id: ${String(context.meeting_id)}`)
  if (context.route) facts.push(`Route: ${String(context.route)}`)

  const shoppingQuery = message ? extractShoppingQuery(message) : null
  if (shoppingQuery) {
    facts.push(`User shopping query: ${shoppingQuery}`)
    const matches = await searchListingsForQuery(service, shoppingQuery)
    if (matches.length) {
      facts.push(
        `Matching marketplace listings: ${matches
          .map(
            (l) =>
              `${l.title} (${listingPriceFact(l)}) id=${l.id} → /listing/${l.slug}`,
          )
          .join('; ')}`,
      )
      facts.push(`Marketplace search: /search?q=${encodeURIComponent(shoppingQuery)}`)
    } else {
      facts.push(
        `No exact listing title matches for “${shoppingQuery}”. Suggest /search?q=${encodeURIComponent(shoppingQuery)} and browsing / .`,
      )
    }
  }

  if (context.listing_id) {
    const { data: listing } = await service
      .from('listings')
      .select('id, title, stock, price, currency, listing_metadata, shop_id, is_active')
      .eq('id', String(context.listing_id))
      .maybeSingle()
    if (listing) {
      facts.push(
        `Listing: ${listing.title} (stock ${listing.stock ?? 'n/a'}, price ${listingPriceFact(listing)}, active ${listing.is_active})`,
      )
    }
  } else if (context.listing_slug) {
    const { data: listing } = await service
      .from('listings')
      .select('id, title, stock, price, currency, listing_metadata, shop_id, is_active')
      .eq('slug', String(context.listing_slug))
      .maybeSingle()
    if (listing) {
      facts.push(
        `Listing: ${listing.title} (id ${listing.id}, stock ${listing.stock ?? 'n/a'}, price ${listingPriceFact(listing)})`,
      )
    }
  }

  if (product === 'commerce' || product === 'account') {
    const { data: orders } = await service
      .from('orders')
      .select('order_number, order_status, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5)
    if (orders?.length) {
      facts.push(
        `Recent orders: ${orders
          .map((o) => `${o.order_number} (${o.order_status || o.status || 'unknown'})`)
          .join('; ')}`,
      )
    } else {
      facts.push('No recent orders found for this user.')
    }
  }

  if (product === 'commerce') {
    const { data: trending } = await service
      .from('listings')
      .select('title, slug, price, listing_metadata')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(4)
    if (trending?.length) {
      facts.push(
        `Fresh marketplace picks: ${trending
          .map((l) => {
            const amount = listingSellingPrice(l)
            return `${l.title} (₹${amount ?? l.price ?? '—'}) → /listing/${l.slug}`
          })
          .join('; ')}`,
      )
    }
  }

  if (product === 'chat') {
    const { count } = await service
      .from('conversation_participants')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
    facts.push(`Conversation memberships: ${count ?? 0}`)
    facts.push('Chat tips: start from /chat; mute in thread header; groups support multi-member chats.')
  }

  if (product === 'cowork') {
    const now = new Date().toISOString()
    const { data: meetings } = await service
      .from('meetings')
      .select('title, scheduled_at, meeting_code, status')
      .eq('host_id', userId)
      .gte('scheduled_at', now)
      .order('scheduled_at', { ascending: true })
      .limit(3)
    if (meetings?.length) {
      facts.push(
        `Upcoming hosted meetings: ${meetings
          .map((m) => `${m.title || 'Meeting'} @ ${m.scheduled_at} (code ${m.meeting_code})`)
          .join('; ')}`,
      )
    } else {
      facts.push('No upcoming hosted meetings.')
    }
    facts.push(
      'Co-Work tips: schedule at /co-work/schedule (AI draft supported); host/join at /co-work; share meeting code or /co-work/meeting/{code}; allow camera/mic permissions.',
    )
  }

  if (product === 'shop') {
    const { data: shops } = await service
      .from('shops')
      .select('id, shop_name, slug')
      .eq('user_id', userId)
      .limit(5)
    const shopIds = (shops ?? []).map((s) => s.id)
    if (shopIds.length) {
      const { data: lowStock } = await service
        .from('listings')
        .select('id, title, stock, shop_id')
        .in('shop_id', shopIds)
        .eq('is_active', true)
        .lte('stock', 5)
        .limit(5)
      facts.push(`Shops owned: ${(shops ?? []).map((s) => s.shop_name).join(', ')}`)
      facts.push(`Manage shop hub: /vendor/myshop`)
      if (lowStock?.length) {
        facts.push(
          `Low-stock listings: ${lowStock
            .map((l) => `${l.title || l.id} (stock ${l.stock})`)
            .join('; ')}`,
        )
      } else {
        facts.push('No low-stock active listings (≤5) found.')
      }

      const { count: openOrders } = await service
        .from('order_items')
        .select('id', { count: 'exact', head: true })
        .in('shop_id', shopIds)
      facts.push(`Order line items across owned shops (sample count): ${openOrders ?? 0}`)

      const { count: activeListings } = await service
        .from('listings')
        .select('id', { count: 'exact', head: true })
        .in('shop_id', shopIds)
        .eq('is_active', true)
      facts.push(`Active listings across owned shops: ${activeListings ?? 0}`)
    } else {
      facts.push('User has no shops yet. Create one at /create-my-shop.')
    }
  }

  if (product === 'community') {
    const { count: following } = await service
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('follower_id', userId)
    facts.push(`People this user follows: ${following ?? 0}`)
    const { count: followers } = await service
      .from('follows')
      .select('id', { count: 'exact', head: true })
      .eq('following_id', userId)
    facts.push(`Followers: ${followers ?? 0}`)
    facts.push(
      'Community tips: post on /community, grow network at /community/network, jobs at /community/jobs.',
    )
  }

  if (product === 'class') {
    const { count: enrollments } = await service
      .from('class_enrollment')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
    facts.push(`Class enrollments: ${enrollments ?? 0}`)
    const { data: courses } = await service
      .from('class_course')
      .select('title, slug')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(4)
    if (courses?.length) {
      facts.push(
        `Published classes: ${courses
          .map((p) => `${p.title}${p.slug ? ` → /class/${p.slug}` : ''}`)
          .join('; ')}`,
      )
    } else {
      facts.push('Browse classes at /class to enroll in programs.')
    }
  }

  // Attach Help articles (title + short content) so both the model and grounded replies can use them.
  const helpCategory = product === 'account' ? 'commerce' : product
  const { data: helpArticles } = await service
    .from('support_knowledge_base')
    .select('title, slug, content')
    .eq('is_active', true)
    .eq('category', helpCategory)
    .order('helpful_count', { ascending: false })
    .limit(6)
  if (helpArticles?.length) {
    facts.push(
      `Related Help articles: ${helpArticles
        .map((a) => `${a.title}${a.slug ? ` (/help?product=${helpCategory}&article=${a.slug})` : ''}`)
        .join('; ')}`,
    )
    for (const article of helpArticles.slice(0, 3)) {
      const excerpt = String(article.content ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220)
      if (excerpt) {
        facts.push(`Help tip — ${article.title}: ${excerpt}`)
      }
    }
  }

  return facts
}

function wantsScheduleMeeting(message: string): boolean {
  const lower = message.toLowerCase()
  const hasMeeting =
    /\b(meeting|co-?work|session|call|sync|huddle|standup|stand-up)\b/.test(lower) ||
    /\bschedule\b/.test(lower)
  const hasScheduleVerb =
    /\b(schedule|book|set\s*up|setup|plan|create|arrange|organize|host)\b/.test(lower)
  const hasWhen =
    /\b(tomorrow|today|tonight|next\s+(mon|tue|wed|thu|fri|sat|sun)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s*(am|pm)|morning|afternoon|evening)\b/.test(
      lower,
    )
  if (hasScheduleVerb && (hasMeeting || hasWhen)) return true
  if (hasMeeting && hasWhen) return true
  return false
}

function formatMeetingDraftReply(draft: {
  title: string
  description: string
  scheduledAt: string | null
  maxParticipants: number | null
  agenda: string[]
}): string {
  const when = draft.scheduledAt
    ? new Date(draft.scheduledAt).toLocaleString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'a time you choose on the schedule form'
  const agenda =
    draft.agenda.length > 0
      ? ` Agenda: ${draft.agenda.map((item, i) => `${i + 1}) ${item}`).join('; ')}.`
      : ''
  return [
    `I drafted a Co-Work meeting for you: “${draft.title}” around ${when}.`,
    draft.description ? `${draft.description.slice(0, 160)}.` : null,
    agenda.trim() || null,
    'Open Schedule meeting to review the title/time, then create it and share the code/link with guests.',
    'Tip: on /co-work/schedule you can also use Create with AI for another draft.',
  ]
    .filter(Boolean)
    .join(' ')
}

/** Grounded in-app assistant used when Gemini is unavailable or errors. */
function fallbackReply(product: AiProduct, message: string, facts: string[]): string {
  const lower = message.toLowerCase()
  const intent = detectIntent(product, message)
  const help = helpHref(product)
  const orderFact = facts.find((f) => f.startsWith('Recent orders:'))
  const noOrders = facts.find((f) => f.startsWith('No recent orders'))
  const shopFact = facts.find((f) => f.startsWith('Shops owned:'))
  const stockFact = facts.find((f) => f.startsWith('Low-stock'))
  const followFact = facts.find((f) => f.startsWith('People this user follows:'))
  const followerFact = facts.find((f) => f.startsWith('Followers:'))
  const classFact = facts.find((f) => f.startsWith('Class enrollments:'))
  const publishedClasses = facts.find((f) => f.startsWith('Published classes:'))
  const meetingFact = facts.find((f) => f.startsWith('Upcoming hosted meetings:'))
  const chatFact = facts.find((f) => f.startsWith('Conversation memberships:'))
  const activeListings = facts.find((f) => f.startsWith('Active listings'))
  const shoppingQuery = extractShoppingQuery(message)
  const matchFact = facts.find((f) => f.startsWith('Matching marketplace listings:'))
  const searchFact = facts.find((f) => f.startsWith('Marketplace search:'))
  const noMatchFact = facts.find((f) => f.startsWith('No exact listing title matches'))
  const freshPicks = facts.find((f) => f.startsWith('Fresh marketplace picks:'))

  if (intent === 'shop_buy' && shoppingQuery) {
    if (matchFact) {
      return [
        `Great — here are live marketplace picks for “${shoppingQuery}”:`,
        matchFact
          .replace(/^Matching marketplace listings:\s*/, '')
          .replace(/\s+id=[0-9a-f-]+/gi, ''),
        'Open Search to see all matches, then checkout from Cart.',
      ].join(' ')
    }
    if (noMatchFact) {
      return `I couldn’t find an exact “${shoppingQuery}” title match. Try Search from the top bar, or browse the marketplace for similar finds.`
    }
    return `Search for “${shoppingQuery}”, open a listing you like, add it to Cart, then checkout.`
  }

  if (intent === 'orders') {
    if (orderFact) {
      return `Here are your latest orders: ${orderFact.replace(/^Recent orders:\s*/, '')} Open Orders anytime for live tracking.`
    }
    return noOrders
      ? 'You don’t have recent orders yet. Browse the marketplace, add items to Cart, then checkout.'
      : 'Open Orders to track deliveries.'
  }

  if (intent === 'returns') {
    return 'Most returns start from Order details when the shop’s policy allows it. Skim Return & refund and Shipping & exchange under Help → Policies, then open Orders.'
  }

  if (intent === 'cart') {
    return 'Open Cart to review quantities and offers, apply a coupon if you have one, then checkout with your address and payment.'
  }

  if (intent === 'favorites') {
    return 'Your saved listings live in Favorites. From there you can reopen anything you hearted.'
  }

  if (intent === 'addresses') {
    return 'Add or edit delivery addresses under Addresses. Checkout asks for one if none is saved yet.'
  }

  if (intent === 'wallet_buyer') {
    return 'Your buyer balance is in Wallet. Seller payouts live under Manage shop → Wallet.'
  }

  if (intent === 'payment_failed') {
    return 'If payment didn’t go through, retry from the failure screen or the order. Try another saved method under Payment methods, then return to Cart or Checkout.'
  }

  if (intent === 'seller') {
    if (/\b(ads?|discount|boost)\b/.test(lower)) {
      return 'Create shop ads under Manage shop → Ads, and run discounts from Discounts. Seller help has step-by-step tips if you get stuck.'
    }
    if (/\b(wallet|payout)\b/.test(lower)) {
      return 'Open Manage shop → Wallet for balances and payouts. Keep bank details current under Settings → Payments.'
    }
    if (/\b(kyc|verif)\b/.test(lower)) {
      return 'Finish Human verification, then open Create shop. Update KYC anytime under Manage shop → Settings → Verification. Seller help walks through the steps.'
    }
    if (/\b(delivery|ship|fulfill)\b/.test(lower)) {
      return 'Manage fulfillment under Manage shop → Delivery and Orders — mark shipped and add tracking when you have it.'
    }
    return [
      shopFact ? `${shopFact}.` : 'Open Manage shop for your hub — or Create shop (from Seller landing) if you don’t have one yet.',
      activeListings ? `${activeListings}.` : null,
      stockFact ? `${stockFact}. Restock under Products.` : 'Keep stock updated so listings stay visible.',
      'From the hub you can handle Orders, Wallet, Ads, and Seller help.',
    ]
      .filter(Boolean)
      .join(' ')
  }

  if (intent === 'community_jobs') {
    return 'Browse roles under Community → Jobs, tailor your profile, and turn on Open to work if it’s available.'
  }

  if (intent === 'community_network') {
    return [
      followFact ? `${followFact}.` : null,
      followerFact ? `${followerFact}.` : null,
      'Grow your circle in Community → Network (or People) — send requests and ask for warm intros.',
    ]
      .filter(Boolean)
      .join(' ')
  }

  if (intent === 'community_post') {
    return 'Share a short professional update on Community (compose from Create). Add 1–2 hashtags and engage on others’ posts.'
  }

  if (intent === 'community_events') {
    return 'Find or host gatherings under Community → Events.'
  }

  if (intent === 'community_groups') {
    return 'Join or start a group under Community → Groups.'
  }

  if (intent === 'community_pages') {
    return 'Browse company pages under Community → Companies, or create one from there.'
  }

  if (intent === 'community_stories') {
    return 'Share a story under Community → Stories. You can boost a post from Community ads when you’re ready.'
  }

  if (intent === 'community_analytics') {
    return 'Open Community → Analytics to see how your posts and reach are doing.'
  }

  if (intent === 'community_articles') {
    return 'Open articles from Community when they’re published, or browse the feed for article posts.'
  }

  if (intent === 'following_shops') {
    return 'Shops you follow live under Following. Open any shop from there to browse new arrivals.'
  }

  if (intent === 'group_order') {
    return 'Group checkout and shared orders open from Orders when you’ve been invited. Each member can pay their part from the group order page.'
  }

  if (intent === 'try_on') {
    return 'On supported listings, open Try-on or View in your room from the product page. If you don’t see it, that shop hasn’t enabled the preview yet.'
  }

  if (intent === 'contacts_invite') {
    return 'Import contacts during onboarding or from Settings when offered. Share an invite link from Invite, and approve QR sign-in from the QR screen when you scan on another device.'
  }

  if (intent === 'chat_calls') {
    return 'Call history is under Chat → Calls. Start audio or video from any conversation header.'
  }

  if (intent === 'chat') {
    if (lower.includes('mute')) {
      return 'Open a conversation in Chat, tap the header menu, and choose Mute.'
    }
    if (lower.includes('group')) {
      return 'Open Chat → Groups — or start one from the Chat inbox.'
    }
    return [
      chatFact ? `${chatFact}.` : null,
      'Open Chat to message someone, or use Groups and Calls from the same inbox.',
    ]
      .filter(Boolean)
      .join(' ')
  }

  if (intent === 'class_media') {
    return 'Class has Video, Audio, and Playlists tabs — or open any program from Class and enroll.'
  }

  if (intent === 'class') {
    if (lower.includes('play') || lower.includes('video') || lower.includes('audio')) {
      return 'For playback issues: refresh, check your connection, try another browser or device, then reopen the lesson from Class.'
    }
    return [
      classFact ? `${classFact}.` : null,
      publishedClasses
        ? `Try these: ${publishedClasses.replace(/^Published classes:\s*/, '')}`
        : 'Browse programs in Class and enroll from a class page.',
    ]
      .filter(Boolean)
      .join(' ')
  }

  if (intent === 'cowork') {
    if (lower.includes('camera') || lower.includes('mic')) {
      return 'Allow camera and mic in browser and system settings, then refresh the meeting. Join or host from Co-Work.'
    }
    if (wantsScheduleMeeting(message)) {
      const draftFact = facts.find((f) => f.startsWith('Suggested meeting draft:'))
      if (draftFact) {
        return `${draftFact.replace(/^Suggested meeting draft:\s*/, '')} Open Co-Work → Schedule to create it and share the code or link.`
      }
      return [
        'To schedule a Co-Work meeting, open Co-Work → Schedule.',
        'Use Create with AI — e.g. “team sync tomorrow at 11am” — then review title and time and create.',
        'After creating, share the meeting code or invite link.',
        meetingFact ? `${meetingFact}.` : null,
      ]
        .filter(Boolean)
        .join(' ')
    }
    if (lower.includes('join') || lower.includes('code')) {
      return 'On Co-Work → Join, enter the meeting code. Ask the host if you don’t have one yet.'
    }
    return [
      meetingFact ? `${meetingFact}.` : 'No upcoming hosted meetings right now.',
      'To schedule one, open Co-Work → Schedule (or host instantly from Co-Work) and share the code or link.',
    ].join(' ')
  }

  if (intent === 'onboarding') {
    return 'Sign in with a one-time code, finish your profile, then explore the app. Selling continues from Create shop after verification. You can replay the welcome tour under Settings → About.'
  }

  if (intent === 'legal') {
    return 'Policies live under Help → Policies — About us, Terms, Privacy, Cookies, Ads, Shipping & exchange, Payment, and Return & refund.'
  }

  if (intent === 'settings') {
    return 'Update your profile and alerts under Settings — account, notifications, privacy, and more.'
  }

  switch (product) {
    case 'commerce':
      return [
        'I can help you shop, track orders, or checkout.',
        freshPicks ? `Fresh picks: ${freshPicks.replace(/^Fresh marketplace picks:\s*/, '')}` : 'Browse the marketplace or Search.',
        'Try: “buy a t-shirt”, “track my order”, or “apply a coupon”.',
      ].join(' ')
    case 'community':
      return 'I can help with posting, networking, and jobs. Try: “what should I post?”, “grow my network”, or “find jobs”.'
    case 'shop':
      return [
        shopFact ? `${shopFact}.` : 'Create your shop from Create shop when you’re ready.',
        'Try: “manage new orders”, “low stock”, or “boost sales”. Your hub is Manage shop.',
      ].join(' ')
    case 'chat':
      return 'I can help with messaging, mute, and groups. Open Chat — try: “start a chat” or “mute a conversation”.'
    case 'class':
      return [
        publishedClasses
          ? `Classes to explore: ${publishedClasses.replace(/^Published classes:\s*/, '')}`
          : 'Browse Class to enroll.',
        'Try: “enroll in a class” or “video won’t play”.',
      ].join(' ')
    case 'cowork':
      return 'I can help schedule, host, or join Co-Work meetings and fix camera/mic. Try: “schedule a meeting for tomorrow at 11am”, “host a meeting”, or “join with code”.'
    default:
      return 'I can help across Marketplace, Community, Chat, Class, Co-Work, and Manage shop. Ask a product question, or open Help anytime.'
  }
}

type LlmCallResult = {
  answer: string | null
  model: string | null
  error: string | null
  keySource: string | null
}

function normalizeApiKey(raw: string | undefined | null): string {
  if (!raw) return ''
  let key = raw.trim()
  // Tolerate secrets stored with quotes or a Bearer prefix.
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim()
  }
  if (key.toLowerCase().startsWith('bearer ')) {
    key = key.slice(7).trim()
  }
  return key
}

function collectGeminiApiKeys(): Array<{ source: string; key: string }> {
  const candidates: Array<{ source: string; env: string }> = [
    { source: 'GEMINI_API_KEY', env: 'GEMINI_API_KEY' },
    { source: 'GOOGLE_AI_API_KEY', env: 'GOOGLE_AI_API_KEY' },
  ]
  const seen = new Set<string>()
  const keys: Array<{ source: string; key: string }> = []
  for (const candidate of candidates) {
    const key = normalizeApiKey(Deno.env.get(candidate.env))
    if (!key || seen.has(key)) continue
    seen.add(key)
    keys.push({ source: candidate.source, key })
  }
  return keys
}

/** Current Gemini Developer API ids — 2.x flash/pro 404 for new keys. */
const LIVE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-flash-latest',
  'gemini-3.6-flash',
] as const

function preferredGeminiModels(): string[] {
  const preferred =
    Deno.env.get('GEMINI_MODEL')?.trim() ||
    Deno.env.get('GOOGLE_AI_MODEL')?.trim() ||
    'gemini-3.5-flash-lite'
  // Prefer lite first — 3.8-flash often returns 503 under load; dead env models are skipped later.
  return [...new Set([preferred, ...LIVE_GEMINI_MODELS])]
}

/** Flash-first list for vision describe (cheaper / less quota pressure than Pro). */
function preferredVisionModels(): string[] {
  const preferred =
    Deno.env.get('GEMINI_VISION_MODEL')?.trim() ||
    Deno.env.get('GEMINI_MODEL')?.trim() ||
    'gemini-3.5-flash-lite'
  return [...new Set([preferred, ...LIVE_GEMINI_MODELS])]
}

type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } }

type GeminiContent = {
  role: 'user' | 'model'
  parts: GeminiPart[]
}

/** Gemini requires alternating user/model turns — merge consecutive same-role messages. */
function toGeminiContents(
  history: ChatMessageRow[],
  userMessage: string,
  extraUserParts: GeminiPart[] = [],
): GeminiContent[] {
  const contents: GeminiContent[] = []

  const push = (role: 'user' | 'model', parts: GeminiPart[]) => {
    const last = contents[contents.length - 1]
    if (last && last.role === role) {
      last.parts.push(...parts)
      return
    }
    contents.push({ role, parts })
  }

  for (const message of history.slice(-12)) {
    const text = String(message.content ?? '').trim()
    if (!text) continue
    push(message.role === 'assistant' ? 'model' : 'user', [{ text }])
  }

  const userParts: GeminiPart[] = [{ text: userMessage }, ...extraUserParts]
  push('user', userParts)

  // API requires the first content to be from the user.
  if (contents.length && contents[0].role !== 'user') {
    contents.unshift({ role: 'user', parts: [{ text: 'Continue.' }] })
  }

  return contents
}

function extractGeminiText(payload: unknown): string | null {
  const candidates = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })
    ?.candidates
  if (!Array.isArray(candidates) || !candidates.length) return null
  for (const candidate of candidates) {
    const parts = candidate?.content?.parts
    if (!Array.isArray(parts)) continue
    const text = parts
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim()
    if (text) return text
  }
  return null
}

async function callGeminiOnce(
  apiKey: string,
  model: string,
  systemPrompt: string,
  contents: GeminiContent[],
  options?: {
    jsonMode?: boolean
    maxOutputTokens?: number
    temperature?: number
    googleSearch?: boolean
  },
): Promise<{ answer: string | null; error: string | null }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
  const generationConfig: Record<string, unknown> = {
    temperature: options?.temperature ?? 0.4,
    maxOutputTokens: options?.maxOutputTokens ?? 4096,
  }
  // Grounding tools and responseMimeType=json are incompatible on many models.
  if (options?.jsonMode && !options?.googleSearch) {
    generationConfig.responseMimeType = 'application/json'
  }
  const requestBody: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents,
    generationConfig,
  }
  if (options?.googleSearch) {
    requestBody.tools = [{ google_search: {} }]
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  })

  if (!response.ok) {
    const text = await response.text()
    let detail = text.slice(0, 400)
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string; status?: string; code?: number } }
      detail = parsed?.error?.message || parsed?.error?.status || detail
    } catch {
      // keep raw slice
    }
    console.error('Gemini error:', response.status, detail)
    return { answer: null, error: `${response.status}: ${detail}` }
  }

  const responsePayload = await response.json()
  const content = extractGeminiText(responsePayload)
  if (content) return { answer: content, error: null }
  const blockReason =
    (responsePayload as { promptFeedback?: { blockReason?: string } })?.promptFeedback
      ?.blockReason ||
    (responsePayload as { candidates?: Array<{ finishReason?: string }> })?.candidates?.[0]
      ?.finishReason
  return {
    answer: null,
    error: blockReason ? `blocked:${blockReason}` : 'empty_completion',
  }
}

async function callGemini(
  systemPrompt: string,
  history: ChatMessageRow[],
  userMessage: string,
  options?: {
    jsonMode?: boolean
    maxOutputTokens?: number
    temperature?: number
    googleSearch?: boolean
  },
): Promise<LlmCallResult> {
  const keys = collectGeminiApiKeys()
  if (!keys.length) {
    console.warn('ai-assist: no Gemini API key set — using fallback replies')
    return { answer: null, model: null, error: 'missing_gemini_api_key', keySource: null }
  }

  const contents = toGeminiContents(history, userMessage)
  const models = preferredGeminiModels()

  let lastError: string | null = null
  for (const { source, key } of keys) {
    for (const model of models) {
      try {
        const result = await callGeminiOnce(key, model, systemPrompt, contents, options)
        if (result.answer) {
          return { answer: result.answer, model, error: null, keySource: source }
        }
        lastError = result.error
        // Invalid key → try next key.
        if (result.error?.startsWith('401') || result.error?.startsWith('403')) break
        // Free-tier exhausted / hard quota — further models on this key will also fail.
        if (
          result.error?.startsWith('429') &&
          /quota|rate.?limit|limit:\s*0|free.?tier/i.test(result.error)
        ) {
          break
        }
        // Retired model id — skip quickly to the next candidate.
        if (
          result.error?.startsWith('404') &&
          /no longer available|not found/i.test(result.error)
        ) {
          continue
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'gemini_fetch_failed'
        console.error('Gemini fetch failed:', lastError)
      }
    }
  }

  return { answer: null, model: null, error: lastError, keySource: keys[0]?.source ?? null }
}

function isGenericPostFallbackContent(content: string): boolean {
  const body = content.trim()
  if (!body) return false
  return (
    /^sharing a quick update on\b/i.test(body) ||
    (/a few things stood out for me as i.?ve been exploring this/i.test(body) &&
      /what.?s resonating for you/i.test(body)) ||
    (/i.?ve been thinking about\b/i.test(body) &&
      /what would you add from your experience/i.test(body)) ||
    (/excited to celebrate\b/i.test(body) && /who else is celebrating a win/i.test(body))
  )
}

function extractTopicFromComposeNotes(seed: string): string {
  const raw = seed.trim()
  if (!raw) return ''
  return raw
    .replace(/^write (a |an |the )?(post |update )?(about|on|regarding)\s+/i, '')
    .replace(/^write about\s+/i, '')
    .replace(/^about\s+/i, '')
    .replace(/#[\w\u00C0-\u024F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
}

async function researchTopicBrief(topic: string): Promise<string> {
  const cleaned = topic.trim()
  if (!cleaned || cleaned.length < 2) return ''
  const researchPrompt = [
    'You research topics for professional social posts.',
    'Return 4–7 short factual bullets about the topic from reliable public knowledge.',
    'Focus on: what it is, who it serves, notable mission/products, why it matters for women-led professionals.',
    'No marketing fluff. No hashtags. No post draft — facts only. Max 600 characters.',
  ].join('\n')
  // Single local call — google_search + multi-model retries routinely exceed the client timeout.
  const local = await callGemini(
    researchPrompt,
    [],
    `Summarize known public facts about: ${cleaned}. If uncertain, say what is commonly associated with the name.`,
    { temperature: 0.3, maxOutputTokens: 700 },
  )
  return local.answer?.trim().slice(0, 900) ?? ''
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim())
  if (!match) return null
  return { mimeType: match[1], data: match[2] }
}

async function callGeminiVision(
  systemPrompt: string,
  imageDataUrl: string,
  userMessage = 'Moderate this listing image.',
  options?: { jsonMode?: boolean },
): Promise<LlmCallResult> {
  const keys = collectGeminiApiKeys()
  if (!keys.length) {
    return { answer: null, model: null, error: 'missing_gemini_api_key', keySource: null }
  }

  const parsed = parseDataUrl(imageDataUrl)
  if (!parsed) {
    return { answer: null, model: null, error: 'invalid_image_data_url', keySource: null }
  }

  // Cap inline image size (~2.5MB base64) to stay within edge + Gemini limits.
  if (parsed.data.length > 3_500_000) {
    return { answer: null, model: null, error: 'image_too_large', keySource: null }
  }

  const contents = toGeminiContents([], userMessage, [
    { inlineData: { mimeType: parsed.mimeType, data: parsed.data } },
  ])
  const models = preferredVisionModels()

  let lastError: string | null = null
  for (const { source, key } of keys) {
    for (const model of models) {
      try {
        const result = await callGeminiOnce(key, model, systemPrompt, contents, {
          jsonMode: options?.jsonMode,
          maxOutputTokens: 1024,
          temperature: 0.2,
        })
        if (result.answer) {
          return { answer: result.answer, model, error: null, keySource: source }
        }
        lastError = result.error
        if (result.error?.startsWith('401') || result.error?.startsWith('403')) break
        // Hard quota — no point hammering every model with the same exhausted key.
        if (/429|RESOURCE_EXHAUSTED|quota|limit:\s*0|denied access/i.test(String(result.error))) {
          continue
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'gemini_fetch_failed'
      }
    }
  }

  return { answer: null, model: null, error: lastError, keySource: keys[0]?.source ?? null }
}

function visionFailureMessage(error: string | null): { error: string; status: number } {
  const detail = String(error ?? '')
  if (/missing_gemini_api_key/i.test(detail)) {
    return {
      error: 'Image search is not configured. Set a Google AI API key on the server.',
      status: 503,
    }
  }
  if (/image_too_large|invalid_image/i.test(detail)) {
    return {
      error: 'That photo is too large or invalid. Try a smaller, clearer product shot.',
      status: 400,
    }
  }
  if (/403|denied access/i.test(detail)) {
    return {
      error:
        'Image search is unavailable for this AI project (access denied). Check Google AI Studio billing/permissions, or type your search instead.',
      status: 503,
    }
  }
  if (/429|RESOURCE_EXHAUSTED|quota|limit:\s*0|free_tier|billing/i.test(detail)) {
    return {
      error:
        'AI image search is out of quota right now. Wait a bit, enable billing in Google AI Studio, or type what you are looking for instead.',
      status: 429,
    }
  }
  return {
    error: 'Could not identify the product in that photo. Try a clearer product shot, or type your search.',
    status: 502,
  }
}

function shortAssistPhrase(text: string, maxWords = 7): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const sentence = clean.split(/[.!?\n]/)[0]?.trim() || clean
  const words = sentence.split(/\s+/).filter(Boolean).slice(0, maxWords)
  const phrase = words.join(' ').replace(/^["'“”]+|["'“”]+$/g, '')
  return phrase.length > 70 ? `${phrase.slice(0, 69).trim()}…` : phrase
}

function localCommentSuggestionList(ctx: {
  postType?: string
  content?: string
  authorName?: string
  eventTitle?: string
  celebrationTitle?: string
  productTitle?: string
  shopName?: string
  articleTitle?: string
  hasMedia?: boolean
  parentComment?: string
  draftText?: string
}): string[] {
  const name = ctx.authorName?.trim().split(/\s+/)[0] || ''
  const draft = (ctx.draftText || '').replace(/\s+/g, ' ').trim().slice(0, 160)
  const parent = (ctx.parentComment || '').replace(/\s+/g, ' ').trim()

  if (draft.length >= 2 && draft.length <= 140) {
    const lower = draft.toLowerCase()
    const occasion = (ctx.celebrationTitle || ctx.eventTitle || '').trim()
    const postPhrase = shortAssistPhrase(parent || ctx.content || '', 4)
    const topic = draft
      .toLowerCase()
      .match(/[a-z0-9']{3,}/g)
      ?.filter(
        (token) =>
          !/^(this|that|with|from|have|been|what|when|where|your|you|about|really|just|very|love|thanks|thank|great|good|nice|would|could|should|here|there|more|also)$/i.test(
            token,
          ),
      )
      .slice(0, 3)
      .join(' ')
    if (/\b(congrat|congrats|celebrat|wish(ing)? you|so proud|proud of you)\b/.test(lower)) {
      return [
        occasion
          ? `Congratulations on ${occasion}! This is so well deserved.`
          : name
            ? `Congratulations, ${name}! So happy for you.`
            : 'Congratulations! This is so well deserved.',
        'Celebrating with you — what a wonderful milestone!',
        'Wishing you every success ahead. Keep shining!',
      ]
    }
    if (/\b(birthday|happy birthday|bday)\b/.test(lower)) {
      return [
        name ? `Happy birthday, ${name}! Hope your day is wonderful.` : 'Happy birthday! Hope your day is wonderful.',
        'Wishing you a year filled with joy and wins.',
        'Have an amazing celebration — you deserve it!',
      ]
    }
    const asking =
      /\?/.test(draft) || /^(how|what|why|when|where|who|can|do|does|is|are)\b/i.test(draft)
    if (asking) {
      return [
        topic ? `Curious about ${topic} — would love your take.` : 'Curious to hear more on this.',
        name
          ? `${name}, what’s been the biggest lesson here so far?`
          : 'What’s been the biggest lesson here so far?',
        postPhrase
          ? `How does this connect with ${postPhrase}?`
          : 'What would you try differently next time?',
      ]
    }
    if (topic) {
      return [
        `Really appreciate this take on ${topic}.`,
        name
          ? `Love how clearly you framed ${topic}, ${name}.`
          : `Love how clearly ${topic} comes through here.`,
        postPhrase
          ? `This hit home around ${topic} — especially with ${postPhrase}.`
          : `This hit home around ${topic}. What sparked it?`,
      ]
    }
    return [
      name
        ? `This really resonates, ${name} — thank you for sharing.`
        : 'This really resonates — thank you for sharing.',
      'Love the honesty here. What’s been the biggest takeaway?',
      parent
        ? 'Thanks for adding this — it really helps the thread.'
        : 'Saving this to come back to.',
    ]
  }

  if (parent) {
    const focus = shortAssistPhrase(parent, 5)
    const isQuestion = /\?/.test(parent)
    const focusUsable =
      Boolean(focus) &&
      !isQuestion &&
      !/^(love|thanks|thank|great|this|that|so|really|nice)\b/i.test(focus)
    return [
      name
        ? `Love this point, ${name} — you put it so clearly.`
        : 'Love this point — you put it so clearly.',
      isQuestion
        ? name
          ? `${name}, that’s a great question — I’m curious too.`
          : 'That’s a great question — I’m curious too.'
        : focusUsable
          ? `So true about ${focus}. How did you figure that out?`
          : 'So true. How did you figure that out?',
      name
        ? `Thanks for adding this, ${name}. It really helps.`
        : 'Thanks for adding this — it really helps.',
      name
        ? `${name}, I’m curious — what would you try next?`
        : 'I’m curious — what would you try next?',
    ]
  }
  const type = (ctx.postType || (ctx.hasMedia ? 'media' : 'text')).toLowerCase()
  switch (type) {
    case 'celebration':
      return [
        ctx.celebrationTitle
          ? `Congrats on ${ctx.celebrationTitle}! This is such wonderful news.`
          : `Congrats${name ? `, ${name}` : ''}! So happy for you.`,
        'Celebrating with you — this is well deserved!',
        'What a moment. Keep shining!',
      ]
    case 'event':
      return [
        ctx.eventTitle
          ? `This looks great — I’m interested in “${ctx.eventTitle}”.`
          : 'This sounds valuable. Is there an easy way to RSVP?',
        'Thanks for sharing the details. Looking forward to it!',
        'I’d love to join. Anything we should prep beforehand?',
      ]
    case 'poll':
      return [
        'Just voted — curious what everyone else thinks.',
        'Great question. Can’t wait to see the results.',
        'This made me pause and rethink my answer. Thanks!',
      ]
    case 'product':
      return [
        ctx.productTitle
          ? `This ${ctx.productTitle} looks lovely — is it available to ship soon?`
          : 'Beautiful find! Where can I learn more or buy this?',
        'Love the details. Do you have size or colour options?',
        'Bookmarking this — thanks for sharing!',
      ]
    case 'shop':
      return [
        ctx.shopName
          ? `Love what you’re building with ${ctx.shopName}. Following along!`
          : 'Your shop looks inspiring — just checked it out.',
        'Amazing curation. Do you ship nationwide?',
        'Rooting for more women-led brands like this.',
      ]
    case 'article':
      return [
        ctx.articleTitle
          ? `Really thoughtful piece on “${ctx.articleTitle}”. Thanks for writing this.`
          : 'Insightful read — I appreciated the practical takeaways.',
        'This resonated. Going to share it with my network.',
        'Clear and useful. Do you have a follow-up on next steps?',
      ]
    case 'media':
    case 'image':
    case 'video': {
      const phrase = shortAssistPhrase(ctx.content || '', 6)
      if (phrase) {
        return [
          `These visuals make “${phrase}” feel real — thanks for sharing!`,
          `Love the energy here around ${phrase}. What inspired it?`,
          'Beautiful capture. More of this, please!',
        ]
      }
      return [
        'These visuals are stunning — thanks for sharing!',
        'Love the energy in this. What inspired it?',
        'Beautiful capture. More of this, please!',
      ]
    }
    default: {
      const phrase = shortAssistPhrase(ctx.content || '', 6)
      if (phrase) {
        return [
          name
            ? `Love this, ${name} — especially ${phrase}.`
            : `Love this — especially ${phrase}.`,
          `This hit home around ${phrase}. What sparked it?`,
          name
            ? `So well said, ${name}. ${phrase} is something more people need to hear.`
            : `So well said. ${phrase} is something more people need to hear.`,
        ]
      }
      return [
        name
          ? `This is so helpful, ${name} — thank you for sharing.`
          : 'This is so helpful — thank you for sharing.',
        'This really resonates. What’s been the biggest lesson so far?',
        'Love the honesty here. Saving this to come back to.',
      ]
    }
  }
}

function parseJsonStringArray(raw: string | null): string[] {
  if (!raw) return []
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => String(item).trim()).filter((item) => item.length > 0 && item.length < 220)
  } catch {
    return []
  }
}

function parseMeetingDraftJson(raw: string | null): {
  title: string
  description: string
  scheduledAt: string | null
  maxParticipants: number | null
  agenda: string[]
} | null {
  if (!raw) return null
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : ''
    if (!title) return null
    const description = typeof parsed.description === 'string' ? parsed.description.trim() : ''
    let scheduledAt: string | null = null
    if (typeof parsed.scheduledAt === 'string' && parsed.scheduledAt.trim()) {
      const d = new Date(parsed.scheduledAt)
      if (!Number.isNaN(d.getTime())) scheduledAt = d.toISOString()
    }
    const maxParticipants =
      typeof parsed.maxParticipants === 'number' && Number.isFinite(parsed.maxParticipants)
        ? Math.min(500, Math.max(2, Math.round(parsed.maxParticipants)))
        : null
    const agenda = Array.isArray(parsed.agenda)
      ? parsed.agenda.map((item) => String(item).trim()).filter(Boolean).slice(0, 6)
      : []
    return { title, description, scheduledAt, maxParticipants, agenda }
  } catch {
    return null
  }
}

function parseTranslateJson(
  raw: string | null,
): { translatedText: string; detectedSourceLang: string | null } | null {
  if (!raw) return null
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const translatedText =
      typeof parsed.translatedText === 'string'
        ? parsed.translatedText.trim()
        : typeof parsed.text === 'string'
          ? parsed.text.trim()
          : ''
    if (!translatedText) return null
    const detected =
      typeof parsed.detectedSourceLang === 'string' && parsed.detectedSourceLang.trim()
        ? parsed.detectedSourceLang.trim().toLowerCase().slice(0, 12)
        : null
    return { translatedText, detectedSourceLang: detected }
  } catch {
    // Model sometimes returns plain translated text.
    if (trimmed && !trimmed.startsWith('{')) {
      return { translatedText: trimmed, detectedSourceLang: null }
    }
    return null
  }
}

const INDIC_LANGS = new Set(['hi', 'bn', 'mr', 'gu', 'pa', 'ta', 'te', 'kn', 'ml', 'or', 'ne', 'si'])

/** True when translated output plausibly matches the viewer's target script. */
function captionLooksLikeTargetLang(text: string, targetLang: string): boolean {
  const base = targetLang.split('-')[0]?.toLowerCase() || 'en'
  const hasLatin = /[A-Za-z]{2,}/.test(text)
  const hasDevanagari = /[\u0900-\u097F]/.test(text)
  const hasArabic = /[\u0600-\u06FF]/.test(text)
  const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text)
  if (INDIC_LANGS.has(base)) return hasDevanagari
  if (base === 'ar' || base === 'ur' || base === 'fa') return hasArabic
  if (base === 'zh' || base === 'ja' || base === 'ko') return hasCjk
  if (base === 'en' || base === 'es' || base === 'fr' || base === 'de' || base === 'pt' || base === 'it') {
    if ((hasDevanagari || hasCjk || hasArabic) && !hasLatin) return false
    return hasLatin || !hasDevanagari
  }
  return true
}

function myMemoryLangCode(code: string): string {
  const base = (code.split('-')[0] || code).toLowerCase()
  if (base === 'zh') return 'zh-CN'
  if (base === 'pt') return 'pt-BR'
  return base
}

async function translateViaMyMemory(
  text: string,
  targetLang: string,
  sourceLang: string,
): Promise<{ translatedText: string; detectedSourceLang: string | null } | null> {
  const target = myMemoryLangCode(targetLang)
  const source =
    sourceLang === 'auto' || sourceLang === 'autodetect'
      ? 'autodetect'
      : myMemoryLangCode(sourceLang)
  try {
    const url = new URL('https://api.mymemory.translated.net/get')
    url.searchParams.set('q', text.slice(0, 450))
    url.searchParams.set('langpair', `${source}|${target}`)
    const response = await fetch(url.toString(), { method: 'GET' })
    if (!response.ok) return null
    const payload = (await response.json()) as {
      responseData?: { translatedText?: string }
      responseStatus?: number
    }
    const translated = payload.responseData?.translatedText?.trim()
    if (!translated || payload.responseStatus !== 200) return null
    // MyMemory sometimes echoes "PLEASE SELECT TWO DISTINCT LANGUAGES" etc.
    if (/PLEASE SELECT|INVALID|MYMEMORY/i.test(translated)) return null
    return {
      translatedText: translated,
      detectedSourceLang: source === 'autodetect' ? null : source.split('-')[0] || source,
    }
  } catch {
    return null
  }
}

function parseModerateImageJson(
  raw: string | null,
): { verdict: 'approved' | 'rejected'; reasons: string[]; confidence: number } | null {
  if (!raw) return null
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const verdict = parsed.verdict === 'rejected' ? 'rejected' : parsed.verdict === 'approved' ? 'approved' : null
    if (!verdict) return null
    const reasons = Array.isArray(parsed.reasons)
      ? parsed.reasons.map((item) => String(item).trim()).filter(Boolean)
      : []
    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.8
    return { verdict, reasons, confidence }
  } catch {
    return null
  }
}

function parseDescribeSearchImageJson(
  raw: string | null,
): { query: string; category: string | null; attributes: string[] } | null {
  if (!raw) return null
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const query = typeof parsed.query === 'string' ? parsed.query.trim() : ''
    if (!query) return null
    const category =
      typeof parsed.category === 'string' && parsed.category.trim()
        ? parsed.category.trim()
        : null
    const attributes = Array.isArray(parsed.attributes)
      ? parsed.attributes.map((item) => String(item).trim()).filter(Boolean).slice(0, 8)
      : []
    return { query: query.slice(0, 120), category, attributes }
  } catch {
    // Fallback: treat plain text as the query.
    const plain = trimmed.replace(/^["']|["']$/g, '').trim()
    if (plain.length >= 2 && plain.length <= 120 && !plain.includes('{')) {
      return { query: plain, category: null, attributes: [] }
    }
    return null
  }
}

function parseListingDraftFromImageJson(raw: string | null): {
  title: string
  description: string
  tags: string[]
  suggestedPriceInr: number | null
  categoryHint: string | null
} | null {
  if (!raw) return null
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const title = typeof parsed.title === 'string' ? parsed.title.trim() : ''
    const description =
      typeof parsed.description === 'string' ? parsed.description.trim() : ''
    if (!title || !description) return null
    const tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .map((item) => String(item).trim().toLowerCase())
          .filter((tag) => tag.length >= 2 && tag.length <= 32)
          .slice(0, 8)
      : []
    const priceRaw = parsed.suggestedPriceInr ?? parsed.suggested_price_inr
    const suggestedPriceInr =
      typeof priceRaw === 'number' && Number.isFinite(priceRaw) && priceRaw > 0
        ? Math.round(priceRaw)
        : typeof priceRaw === 'string' && Number.isFinite(Number(priceRaw))
          ? Math.round(Number(priceRaw))
          : null
    const categoryHint =
      typeof parsed.categoryHint === 'string' && parsed.categoryHint.trim()
        ? parsed.categoryHint.trim()
        : typeof parsed.category === 'string' && parsed.category.trim()
          ? parsed.category.trim()
          : null
    return {
      title: title.slice(0, 120),
      description: description.slice(0, 4000),
      tags,
      suggestedPriceInr,
      categoryHint,
    }
  } catch {
    return null
  }
}

function parseAiSearchJson(
  raw: string | null,
): {
  searchTerm: string
  category: string | null
  minPrice: number | null
  maxPrice: number | null
  listingType: 'physical' | 'digital' | null
  rationale: string
} | null {
  if (!raw) return null
  const trimmed = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const searchTerm =
      typeof parsed.searchTerm === 'string'
        ? parsed.searchTerm.trim()
        : typeof parsed.query === 'string'
          ? parsed.query.trim()
          : ''
    if (!searchTerm) return null
    const minPrice =
      typeof parsed.minPrice === 'number' && Number.isFinite(parsed.minPrice)
        ? parsed.minPrice
        : null
    const maxPrice =
      typeof parsed.maxPrice === 'number' && Number.isFinite(parsed.maxPrice)
        ? parsed.maxPrice
        : null
    const listingType =
      parsed.listingType === 'physical' || parsed.listingType === 'digital'
        ? parsed.listingType
        : null
    const category =
      typeof parsed.category === 'string' && parsed.category.trim()
        ? parsed.category.trim()
        : null
    const rationale =
      typeof parsed.rationale === 'string' && parsed.rationale.trim()
        ? parsed.rationale.trim().slice(0, 280)
        : `Showing results for “${searchTerm}”.`
    return {
      searchTerm: searchTerm.slice(0, 120),
      category,
      minPrice,
      maxPrice,
      listingType,
      rationale,
    }
  } catch {
    return null
  }
}

function fallbackMeetingDraft(prompt: string, _timeZone: string) {
  const lower = prompt.toLowerCase()
  let title = 'Co-Work session'
  if (/\b1\s*:\s*1\b|\bone[\s-]?on[\s-]?one\b/.test(lower)) title = '1:1 sync'
  else if (/\binterview\b/.test(lower)) title = 'Interview session'
  else if (/\bworkshop\b/.test(lower)) title = 'Workshop'
  else if (/\bstandup|stand-up|daily\b/.test(lower)) title = 'Daily standup'
  else if (/\blaunch\b/.test(lower)) title = 'Launch planning'
  else if (/\binvestor\b/.test(lower)) title = 'Investor update'
  else if (/\bweekly\b/.test(lower)) title = 'Weekly team sync'
  else {
    const cleaned = prompt.replace(/\b(tomorrow|today|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\s*(am|pm))\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (cleaned.length >= 4) title = cleaned.slice(0, 60)
  }

  const now = new Date()
  const scheduled = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  scheduled.setMinutes(0, 0, 0)
  if (/\btomorrow\b/.test(lower)) {
    scheduled.setDate(now.getDate() + 1)
  }
  const hourMatch = lower.match(/\b(\d{1,2})\s*(am|pm)\b/)
  if (hourMatch) {
    let hour = Number(hourMatch[1])
    const meridiem = hourMatch[2]
    if (meridiem === 'pm' && hour < 12) hour += 12
    if (meridiem === 'am' && hour === 12) hour = 0
    scheduled.setHours(hour, 0, 0, 0)
  } else {
    scheduled.setHours(11, 0, 0, 0)
  }

  const agenda = [
    'Welcome and agenda check',
    'Main discussion / decisions',
    'Next steps and owners',
  ]

  return {
    title,
    description: `Meeting drafted from: “${prompt.trim().slice(0, 160)}”`,
    scheduledAt: scheduled.toISOString(),
    maxParticipants: /\bworkshop|all[\s-]?hands\b/.test(lower) ? 50 : 20,
    agenda,
  }
}

function parsePostDraftJson(raw: string | null): {
  title: string | null
  content: string
  gifQuery: string | null
  suggestPhoto: boolean
  suggestVideo: boolean
} | null {
  if (!raw) return null
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const content = typeof parsed.content === 'string' ? parsed.content.trim() : ''
    if (!content) return null
    const title =
      typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : null
    const gifQuery =
      typeof parsed.gifQuery === 'string' && parsed.gifQuery.trim()
        ? parsed.gifQuery.trim().slice(0, 80)
        : null
    return {
      title,
      content,
      gifQuery,
      suggestPhoto: Boolean(parsed.suggestPhoto),
      suggestVideo: Boolean(parsed.suggestVideo),
    }
  } catch {
    return null
  }
}

function parsePostSuggestionChips(raw: string | null): Array<{ label: string; draft: string }> {
  if (!raw) return []
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((row) => {
        if (!row || typeof row !== 'object') return null
        const item = row as Record<string, unknown>
        const label = typeof item.label === 'string' ? item.label.trim() : ''
        const draft = typeof item.draft === 'string' ? item.draft.trim() : ''
        if (!label || !draft) return null
        return { label, draft }
      })
      .filter((row): row is { label: string; draft: string } => !!row)
  } catch {
    return []
  }
}

function parseShopDraftJson(
  raw: string | null,
): { names: string[]; description: string } | null {
  if (!raw) return null
  const trimmed = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```$/i, '')
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>
    const names = Array.isArray(parsed.names)
      ? parsed.names.map((item) => String(item).trim()).filter((item) => item.length >= 2 && item.length <= 80)
      : []
    const description =
      typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 1000) : ''
    if (!names.length) return null
    return { names, description }
  } catch {
    return null
  }
}

function fallbackShopDraft(input: {
  prompt: string
  categories: string[]
  currentName: string
}): { names: string[]; description: string } {
  const category = input.categories[0] || 'handmade goods'
  const seed = input.currentName.trim() || input.prompt.trim().slice(0, 28) || 'Studio'
  const base = seed.replace(/[^a-zA-Z0-9\s&'-]/g, '').trim() || 'Velvet'
  const names = [
    `${base} Collective`,
    `The ${base} Shop`,
    `${base} & Co.`,
    `Maison ${base}`,
    `${base} Atelier`,
    `Little ${base}`,
  ].map((name) => name.slice(0, 40))

  return {
    names,
    description: `A women-owned shop for ${category.toLowerCase()}. Thoughtfully made pieces, honest details, and a warm welcome for every shopper.`,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } },
    )

    const service = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData.user) return json({ error: 'Unauthorized' }, 401)
    const userId = authData.user.id

    const body = (await req.json()) as AssistBody
    const action = String(body.action ?? '')
    const product = normalizeProduct(body.product)
    const contextPage = typeof body.contextPage === 'string' ? body.contextPage : undefined
    const context =
      body.context && typeof body.context === 'object' && !Array.isArray(body.context)
        ? body.context
        : {}

    if (action === 'suggestions') {
      const suggestions = await loadSuggestions(supabase, product, contextPage)
      return json({ suggestions, product, contextPage: contextPage ?? null })
    }

    if (action === 'comment_suggestions') {
      const postType = typeof context.post_type === 'string' ? context.post_type : ''
      const postContent = typeof context.post_content === 'string' ? context.post_content : ''
      const authorName = typeof context.author_name === 'string' ? context.author_name : ''
      const postAuthorName =
        typeof context.post_author_name === 'string' ? context.post_author_name : ''
      const parentComment =
        typeof context.parent_comment === 'string' ? context.parent_comment.trim() : ''
      const draftText =
        typeof context.draft_text === 'string'
          ? context.draft_text.replace(/\s+/g, ' ').trim().slice(0, 160)
          : ''
      const isReply = Boolean(parentComment)
      const existingComments = Array.isArray(context.existing_comments)
        ? context.existing_comments
            .map((row) => {
              if (!row || typeof row !== 'object') return null
              const item = row as { author_name?: unknown; content?: unknown }
              const content =
                typeof item.content === 'string' ? item.content.replace(/\s+/g, ' ').trim() : ''
              if (content.length < 8) return null
              const who =
                typeof item.author_name === 'string' && item.author_name.trim()
                  ? item.author_name.trim()
                  : 'Member'
              return `${who}: ${content.slice(0, 160)}`
            })
            .filter((row): row is string => Boolean(row))
            .slice(0, 5)
        : []
      const local = localCommentSuggestionList({
        postType,
        content: postContent,
        authorName,
        eventTitle: typeof context.event_title === 'string' ? context.event_title : '',
        celebrationTitle:
          typeof context.celebration_title === 'string' ? context.celebration_title : '',
        productTitle: typeof context.product_title === 'string' ? context.product_title : '',
        shopName: typeof context.shop_name === 'string' ? context.shop_name : '',
        articleTitle: typeof context.article_title === 'string' ? context.article_title : '',
        hasMedia: Boolean(context.has_media),
        parentComment,
        draftText,
      })

      const systemPrompt = [
        isReply
          ? 'You write LinkedIn AI “suggested reply” chips for a community comment thread on SHEconomy.'
          : 'You write LinkedIn AI “suggested comment” chips for a community feed on SHEconomy.',
        'Return ONLY a JSON array of 3 or 4 strings. No markdown fences.',
        'Match LinkedIn Collaborative Articles / AI comment tone: friendly, conversational, tap-to-post.',
        'Each chip: 1 short reaction + optional specific detail or question. Prefer 45–110 characters. Max 140.',
        'Sound like a real person talking to a peer — not a corporate coach or press release.',
        'Good openers: “Love this…”, “So true…”, “This hit home…”, “Thanks for adding…”, “I’m curious…”.',
        'Avoid stiff lines (“Appreciate you putting this out there”, “Bookmarking this to revisit later”) and empty filler (“Great post!” alone).',
        'Vary openings — do not repeat the same template across suggestions.',
        'Mix the set: one appreciation, one specific callout from the source, one curious question, optionally one soft add-on.',
        'VOICE: Write as a peer member. Never speak as the original post author. Never claim their venture, product, or story as yours.',
        'Do not invent private facts (pricing, shipping, methods) the post does not state.',
        draftText
          ? 'CRITICAL: The member is already typing. Write 3–4 COMPLETE LinkedIn-style alternate comments related to their intent/keywords. Do NOT concatenate, paste, or prefix their draft text into the chips. Never return the draft unchanged. Prefer fresh peer comments that stay on-topic.'
          : '',
        isReply
          ? 'CRITICAL: These are REPLIES to a specific comment. Engage that commenter’s point as a peer. The post excerpt and other comments are background only — do NOT rewrite a top-level reaction to the post, and do NOT answer as if you are the poster.'
          : 'Ground each suggestion in the post excerpt. If recent comments are provided, lightly continue the conversation without copying them verbatim.',
        languageDirective(context, body),
        `Post type: ${postType || 'text'}.`,
        isReply
          ? authorName
            ? `Comment author (reply to): ${authorName}.`
            : ''
          : authorName
            ? `Post author: ${authorName}.`
            : '',
        isReply && postAuthorName ? `Original post author: ${postAuthorName}.` : '',
        postContent ? `Post excerpt: ${postContent.slice(0, 400)}` : '',
        isReply ? `Comment you are replying to: ${parentComment.slice(0, 280)}` : '',
        draftText ? `Member is typing: ${draftText}` : '',
        existingComments.length
          ? `Recent comments in thread:\n- ${existingComments.join('\n- ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')

      const completion = await callGemini(
        systemPrompt,
        [],
        draftText
          ? isReply
            ? 'Generate 3–4 complete LinkedIn-style suggested replies related to the member’s intent. Do not concatenate or paste their draft. Stay conversational; do not impersonate the poster.'
            : 'Generate 3–4 complete LinkedIn-style suggested comments related to the member’s intent. Do not concatenate or paste their draft. Stay conversational and grounded in the post.'
          : isReply
            ? 'Generate 3–4 LinkedIn-style suggested replies as a JSON string array. Warm, specific, conversational. Address the comment, not the post; do not impersonate the poster.'
            : 'Generate 3–4 LinkedIn-style suggested comments as a JSON string array. Warm, specific, conversational, grounded in the post and thread.',
      )
      const fromModel = parseJsonStringArray(completion.answer)
      return json({
        suggestions: fromModel.length ? fromModel.slice(0, 4) : local,
        usedFallback: !fromModel.length,
        product: 'community',
      })
    }

    if (action === 'comment_draft') {
      const prompt = typeof body.message === 'string' ? body.message.trim() : ''
      const postType = typeof context.post_type === 'string' ? context.post_type : 'text'
      const postContent = typeof context.post_content === 'string' ? context.post_content : ''
      const authorName = typeof context.author_name === 'string' ? context.author_name : ''
      const postAuthorName =
        typeof context.post_author_name === 'string' ? context.post_author_name : ''
      const parentComment =
        typeof context.parent_comment === 'string' ? context.parent_comment.trim() : ''
      const isReply = Boolean(parentComment)
      const existingComments = Array.isArray(context.existing_comments)
        ? context.existing_comments
            .map((row) => {
              if (!row || typeof row !== 'object') return null
              const item = row as { author_name?: unknown; content?: unknown }
              const content =
                typeof item.content === 'string' ? item.content.replace(/\s+/g, ' ').trim() : ''
              if (content.length < 8) return null
              const who =
                typeof item.author_name === 'string' && item.author_name.trim()
                  ? item.author_name.trim()
                  : 'Member'
              return `${who}: ${content.slice(0, 160)}`
            })
            .filter((row): row is string => Boolean(row))
            .slice(0, 5)
        : []
      const systemPrompt = [
        isReply
          ? 'You are SHERPA — write one LinkedIn AI-style reply to a community comment on SHEconomy.'
          : 'You are SHERPA — write one LinkedIn AI-style community comment for SHEconomy.',
        'Return ONLY JSON with key: content (string).',
        'content: 1–2 warm, conversational sentences (roughly 50–220 characters). Natural punctuation. No hashtag spam. No markdown.',
        'Match LinkedIn AI comment tone: friendly peer, specific, easy to post as-is.',
        'If the member left notes, expand or polish them into a ready-to-post message — never echo the instruction.',
        'VOICE: Write as a peer member. Never speak as the original post author. Never invent that you own the venture, product, or process described in the post.',
        isReply
          ? 'If notes are empty, write an original peer reply that engages the commenter’s point. The original post and other comments are background only — do not sound like a top-level post reaction or like the poster answering.'
          : 'If notes are empty, write an original peer comment grounded in the post. If recent comments exist, you may lightly continue the conversation without copying them.',
        'Never invent unverifiable claims. Never be salesy or generic (“Great post!” / “Nice comment!” alone is not enough).',
        languageDirective(context, body),
        `Post type: ${postType}.`,
        isReply
          ? authorName
            ? `Comment author (reply to): ${authorName}.`
            : ''
          : authorName
            ? `Post author: ${authorName}.`
            : '',
        isReply && postAuthorName ? `Original post author: ${postAuthorName}.` : '',
        postContent ? `Post excerpt: ${postContent.slice(0, 500)}` : '',
        isReply ? `Comment you are replying to: ${parentComment.slice(0, 280)}` : '',
        existingComments.length
          ? `Recent comments in thread:\n- ${existingComments.join('\n- ')}`
          : '',
        typeof context.event_title === 'string' && context.event_title
          ? `Event: ${context.event_title}`
          : '',
        typeof context.celebration_title === 'string' && context.celebration_title
          ? `Celebration: ${context.celebration_title}`
          : '',
        typeof context.product_title === 'string' && context.product_title
          ? `Product: ${context.product_title}`
          : '',
        typeof context.shop_name === 'string' && context.shop_name
          ? `Shop: ${context.shop_name}`
          : '',
        typeof context.article_title === 'string' && context.article_title
          ? `Article: ${context.article_title}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')

      const userTurn = [
        isReply ? 'Member reply notes:' : 'Member comment notes:',
        prompt ||
          (isReply
            ? '(none — write a peer reply to the comment above)'
            : '(none — write a peer comment from the post and thread)'),
        '',
        isReply ? 'Return the reply as JSON now.' : 'Return the comment as JSON now.',
      ].join('\n')

      const completion = await callGemini(systemPrompt, [], userTurn, {
        jsonMode: true,
        temperature: 0.7,
        maxOutputTokens: 400,
      })
      let content = ''
      if (completion.answer) {
        try {
          const trimmed = completion.answer
            .trim()
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/```$/i, '')
          const parsed = JSON.parse(trimmed) as { content?: unknown }
          if (typeof parsed.content === 'string') content = parsed.content.trim()
        } catch {
          const plain = completion.answer
            .trim()
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/```$/i, '')
            .trim()
          if (plain && !plain.startsWith('{')) content = plain
        }
      }
      if (content.length >= 12) {
        return json({
          content: content.slice(0, 500),
          usedFallback: false,
          product: 'community',
        })
      }
      console.error('comment_draft failed', {
        geminiError: completion.error,
        hadAnswer: Boolean(completion.answer),
      })
      return json({
        error: 'SHERPA could not draft this comment. Try again.',
        usedFallback: true,
        product: 'community',
      })
    }

    if (action === 'meeting_draft') {
      const prompt = typeof body.message === 'string' ? body.message.trim() : ''
      if (!prompt) return json({ error: 'message required' }, 400)
      const timeZone =
        typeof context.time_zone === 'string' && context.time_zone
          ? context.time_zone
          : 'Asia/Kolkata'

      const fallback = fallbackMeetingDraft(prompt, timeZone)
      const systemPrompt = [
        'You draft professional video-meeting details for SHEconomy Co-Work meetings.',
        'Return ONLY JSON with keys: title (string), description (string), scheduledAt (ISO 8601 string or null), maxParticipants (number or null), agenda (string array).',
        'Prefer practical titles. Agenda should be 3 short bullets.',
        languageDirective(context, body),
        'Write title, description, and agenda items in the preferred language.',
        `User timezone: ${timeZone}. Current time UTC: ${new Date().toISOString()}.`,
        'If the user mentions a relative time (tomorrow, Friday 3pm), resolve scheduledAt in ISO.',
      ].join('\n')

      const completion = await callGemini(systemPrompt, [], prompt)
      const parsed = parseMeetingDraftJson(completion.answer)
      if (parsed) {
        return json({ ...parsed, usedFallback: false, product: 'cowork' })
      }
      return json({ ...fallback, usedFallback: true, product: 'cowork' })
    }

    if (action === 'post_draft') {
      const prompt = typeof body.message === 'string' ? body.message.trim() : ''
      const photoCount = Number(context.photo_count ?? 0) || 0
      const videoCount = Number(context.video_count ?? 0) || 0
      const link =
        context.link && typeof context.link === 'object'
          ? (context.link as { url?: string; title?: string; description?: string })
          : null
      const hasMedia = photoCount > 0 || videoCount > 0 || Boolean(link?.url)
      if (!prompt && !hasMedia) return json({ error: 'message required' }, 400)
      const composeMode =
        typeof context.compose_mode === 'string' && context.compose_mode
          ? context.compose_mode
          : 'text'
      const memberName =
        typeof context.member_name === 'string' ? context.member_name.trim() : ''
      const headline = typeof context.headline === 'string' ? context.headline.trim() : ''
      const location = typeof context.location === 'string' ? context.location.trim() : ''
      const occupation =
        typeof context.occupation === 'string' ? context.occupation.trim() : ''
      const topic = extractTopicFromComposeNotes(prompt || link?.title || '')
      const researchBrief = topic ? await researchTopicBrief(topic) : ''

      const systemPrompt = [
        'You are SHERPA — research-informed LinkedIn-style post writer for SHEconomy (women-led community).',
        productPlaybook('community'),
        'Return ONLY JSON with keys: title (string or null), content (string).',
        'title is required for article mode; otherwise null.',
        'Use the RESEARCH BRIEF and MEMBER CONTEXT below. Turn member notes into a COMPLETE ready-to-publish post.',
        'Do NOT return only hashtags. Do NOT invent unverifiable stats. Prefer brief facts from research; if research is thin, still write a thoughtful first-person post about the topic.',
        'content: 2–4 short paragraphs (roughly 350–900 characters for text modes, up to 2200 for article). First-person professional voice.',
        'Structure: (1) hook naming the topic/brand, (2) 1–2 concrete insights grounded in research, (3) community question or CTA.',
        'If notes say “Write about X”, expand X — never echo the instruction.',
        'Keep member hashtags at the end; add at most 1–2 more. Hashtags alone are never valid.',
        'Never use filler like “Sharing a quick update on…” or “what’s resonating for you”.',
        'No markdown fences. No bullet lists unless article mode. No image/GIF suggestions.',
        languageDirective(context, body),
        'Write the post content (and title when present) in the preferred language.',
        `Compose mode: ${composeMode}.`,
        topic ? `TOPIC: ${topic}` : '',
        researchBrief ? `RESEARCH BRIEF:\n${researchBrief}` : 'RESEARCH BRIEF: (none — use careful general knowledge).',
        memberName || headline || location || occupation
          ? `MEMBER CONTEXT: ${[memberName && `name=${memberName}`, headline && `headline=${headline}`, occupation && `occupation=${occupation}`, location && `location=${location}`].filter(Boolean).join('; ')}`
          : '',
        photoCount > 0 ? `Member already attached ${photoCount} photo(s) — reference them naturally.` : '',
        videoCount > 0 ? `Member already attached ${videoCount} video(s) — reference them naturally.` : '',
        link?.url
          ? `Shared link: ${link.url}${link.title ? ` (${link.title})` : ''}${link.description ? ` — ${String(link.description).slice(0, 200)}` : ''}. Make the link the subject of the post.`
          : '',
      ]
        .filter(Boolean)
        .join('\n')

      const userTurn = [
        'Member notes from create-post textarea:',
        prompt || '(media/link only)',
        '',
        'Write the complete community post now as JSON.',
      ].join('\n')
      let completion = await callGemini(systemPrompt, [], userTurn, {
        jsonMode: true,
        temperature: 0.7,
        maxOutputTokens: 1200,
      })
      let parsed = parsePostDraftJson(completion.answer)
      if (!parsed?.content) {
        completion = await callGemini(systemPrompt, [], userTurn, {
          temperature: 0.7,
          maxOutputTokens: 1200,
        })
        parsed = parsePostDraftJson(completion.answer)
      }
      if (!parsed?.content && completion.answer && completion.answer.trim().length >= 160) {
        const plain = completion.answer
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/```$/i, '')
          .trim()
        if (plain && !plain.trimStart().startsWith('{')) {
          parsed = {
            title: null,
            content: plain,
            gifQuery: null,
            suggestPhoto: false,
            suggestVideo: false,
          }
        }
      }
      const bodyText = parsed?.content?.trim() ?? ''
      const withoutTags = bodyText
        .replace(/#[\w\u00C0-\u024F]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const leaked =
        !!bodyText &&
        (/you are sherpa writing/i.test(bodyText) ||
          /member notes\s*\/\s*topic:/i.test(bodyText) ||
          isGenericPostFallbackContent(bodyText) ||
          (prompt && bodyText === prompt.trim()) ||
          withoutTags.length < 120)
      if (parsed?.content && !leaked) {
        return json({
          title: parsed.title,
          content: parsed.content,
          usedFallback: false,
          product: 'community',
        })
      }
      console.error('post_draft failed', {
        geminiError: completion.error,
        hadAnswer: Boolean(completion.answer),
      })
      return json({
        error: 'SHERPA could not draft this post. Try again.',
        usedFallback: true,
        product: 'community',
      })
    }

    if (action === 'post_suggestions') {
      const composeMode =
        typeof context.compose_mode === 'string' && context.compose_mode
          ? context.compose_mode
          : 'text'
      const seed =
        typeof context.prompt === 'string' ? context.prompt.trim().slice(0, 160) : ''
      const photoCount = Number(context.photo_count ?? 0) || 0
      const videoCount = Number(context.video_count ?? 0) || 0
      const link =
        context.link && typeof context.link === 'object'
          ? (context.link as { url?: string; title?: string })
          : null
      const systemPrompt = [
        'You suggest short create-post starter chips for SHEconomy Community.',
        'Return ONLY a JSON array of 3 objects: { "label": string, "draft": string }.',
        'label: 2–4 words, never copy the member prompt.',
        'draft: a COMPLETE ready-to-publish post (2–3 short paragraphs), never an instruction echo.',
        'Warm, professional, women-led tone. At most 2 hashtags. No markdown.',
        languageDirective(context, body),
        `Compose mode: ${composeMode}.`,
        seed ? `Member topic hint: ${seed}` : 'Member has not typed a topic yet — invent useful starters.',
        photoCount > 0 ? `Photos attached: ${photoCount}.` : '',
        videoCount > 0 ? `Videos attached: ${videoCount}.` : '',
        link?.url ? `Link: ${link.url}${link.title ? ` (${link.title})` : ''}.` : '',
      ]
        .filter(Boolean)
        .join('\n')

      const completion = await callGemini(
        systemPrompt,
        [],
        seed || 'Suggest 3 original community post starters.',
      )
      const suggestions = parsePostSuggestionChips(completion.answer)
      if (suggestions.length) {
        return json({ suggestions: suggestions.slice(0, 4), product: 'community' })
      }
      return json({ suggestions: [], product: 'community' })
    }

    if (action === 'shop_draft') {
      const prompt =
        typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : 'Suggest shop names and a short description for a women-owned storefront'
      const categories = Array.isArray(context.categories)
        ? context.categories.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
        : []
      const currentName =
        typeof context.current_name === 'string' ? context.current_name.trim() : ''
      const currentDescription =
        typeof context.current_description === 'string'
          ? context.current_description.trim()
          : ''

      const fallback = fallbackShopDraft({ prompt, categories, currentName })
      const systemPrompt = [
        'You help women entrepreneurs name and describe their SHEconomy storefront.',
        'Return ONLY JSON with keys: names (string array of 4-6 unique shop names), description (one warm storefront blurb, 80-220 characters).',
        'Names must be brandable, memorable, under 40 characters, no trademarked brands, no ALL CAPS spam.',
        'Description should mention what they sell and who they serve. No hashtag spam. No markdown fences.',
        languageDirective(context, body),
        'Write the description in the preferred language. Shop names may stay brandable when natural.',
        categories.length ? `Categories: ${categories.join(', ')}.` : '',
        currentName ? `Current name draft: ${currentName}.` : '',
        currentDescription ? `Current description draft: ${currentDescription.slice(0, 280)}.` : '',
      ]
        .filter(Boolean)
        .join('\n')

      const completion = await callGemini(systemPrompt, [], prompt)
      const parsed = parseShopDraftJson(completion.answer)
      if (parsed && parsed.names.length) {
        return json({
          names: parsed.names.slice(0, 6),
          description: parsed.description || fallback.description,
          usedFallback: false,
          product: 'shop',
        })
      }
      return json({ ...fallback, usedFallback: true, product: 'shop' })
    }

    if (action === 'feedback') {
      const suggestionId = typeof body.suggestionId === 'string' ? body.suggestionId : ''
      if (!suggestionId) return json({ error: 'suggestionId required' }, 400)

      const { data: row } = await service
        .from('smart_suggestions')
        .select('id, usage_count, success_rate')
        .eq('id', suggestionId)
        .maybeSingle()

      if (row) {
        const usage = (row.usage_count ?? 0) + 1
        const prevRate = Number(row.success_rate ?? 0)
        const helpful = body.helpful !== false
        const successRate = Math.min(
          1,
          Math.max(0, (prevRate * (usage - 1) + (helpful ? 1 : 0)) / usage),
        )
        await service
          .from('smart_suggestions')
          .update({ usage_count: usage, success_rate: successRate, updated_at: new Date().toISOString() })
          .eq('id', suggestionId)
      }

      await service.from('ai_learning_data').insert({
        interaction_id: suggestionId,
        user_feedback: body.helpful === false ? 'not_helpful' : 'helpful',
        feedback_details: typeof body.message === 'string' ? body.message : null,
      })

      return json({ ok: true })
    }

    if (action === 'chat') {
      const message = typeof body.message === 'string' ? body.message.trim() : ''
      if (!message) return json({ error: 'message required' }, 400)

      let sessionId = typeof body.sessionId === 'string' ? body.sessionId : null
      const shoppingQuery = extractShoppingQuery(message)
      const intent = detectIntent(product, message)
      const requestedAgent = isSherpaAgent(context.sherpa_agent) ? context.sherpa_agent : null
      const agent = requestedAgent ?? routeSherpaAgent(intent, product, message)
      const humanHandoff = wantsHumanHandoff(message) || context.human_handoff === true
      const effectiveProduct = resolveEffectiveProduct(product, intent, shoppingQuery)
      const scheduleRequested = wantsScheduleMeeting(message)
      const timeZone =
        typeof context.time_zone === 'string' && context.time_zone
          ? context.time_zone
          : 'Asia/Kolkata'

      let meetingDraft: ReturnType<typeof fallbackMeetingDraft> | null = null
      if (scheduleRequested) {
        const draftSystem = [
          'You draft professional video-meeting details for SHEconomy Co-Work meetings.',
          'Return ONLY JSON with keys: title (string), description (string), scheduledAt (ISO 8601 string or null), maxParticipants (number or null), agenda (string array).',
          'Prefer practical titles. Agenda should be 3 short bullets.',
          `User timezone: ${timeZone}. Current time UTC: ${new Date().toISOString()}.`,
          'If the user mentions a relative time (tomorrow, Friday 3pm), resolve scheduledAt in ISO.',
        ].join('\n')
        const draftCompletion = await callGemini(draftSystem, [], message)
        meetingDraft =
          parseMeetingDraftJson(draftCompletion.answer) ?? fallbackMeetingDraft(message, timeZone)
      }

      const facts = await buildGrounding(service, userId, effectiveProduct, context, message)
      if (meetingDraft) {
        facts.push(
          `Suggested meeting draft: title="${meetingDraft.title}"; when=${meetingDraft.scheduledAt ?? 'unset'}; maxParticipants=${meetingDraft.maxParticipants ?? 'default'}; agenda=${meetingDraft.agenda.join(' | ') || 'none'}; description=${meetingDraft.description.slice(0, 160)}`,
        )
      }
      const listingLinks: DeepLink[] = []
      const matchFact = facts.find((f) => f.startsWith('Matching marketplace listings:'))
      if (matchFact) {
        const parts = matchFact.replace(/^Matching marketplace listings:\s*/, '').split(';')
        for (const part of parts.slice(0, 3)) {
          const href = part.match(/→\s*(\/listing\/[^\s)]+)/)?.[1]
          const title = part.split(' (₹')[0]?.trim()
          if (href && title) listingLinks.push({ label: title.slice(0, 40), href })
        }
      }
      const scheduleHref = meetingDraft
        ? `/co-work/schedule?prompt=${encodeURIComponent(message.slice(0, 240))}`
        : '/co-work/schedule'
      const listingIds = listingIdsFromFacts(facts)
      const deepLinks = [
        ...(humanHandoff
          ? [{ label: 'Talk to support', href: helpHref(product === 'shop' ? 'shop' : effectiveProduct) }]
          : []),
        ...listingLinks,
        ...(meetingDraft
          ? [{ label: 'Create this meeting', href: scheduleHref }]
          : []),
        ...productDeepLinks(effectiveProduct, shoppingQuery),
      ].filter(
        (link, index, arr) =>
          arr.findIndex((other) => other.href === link.href && other.label === link.label) === index,
      )
      const systemPrompt = [
        'You are SHERPA — one unified assistant for SHEconomy. Keep one conversation, shared identity, and shared context.',
        `Orchestrator routed this turn to the ${SHERPA_AGENT_META[agent].label} agent (${SHERPA_AGENT_META[agent].focus}). Answer in that specialty while staying helpful across Marketplace, Community, Manage Shop, Chat, Class, and Co-Work.`,
        'Use the shared SHEconomy services behind the scenes: permissions, search, commerce, notifications, analytics, and human handoff.',
        'Sound helpful and human: short plain sentences, everyday words, no jargon or URL dumps.',
        'Answer in 2–5 short sentences. Lead with the useful answer, then one clear next step.',
        'Name screens the way members see them (Orders, Cart, Favorites, Manage shop, Community, Chat, Class, Co-Work). Deep links already carry the paths — do not paste raw URLs.',
        'Stay on the user’s intent. For shopping, recommend Matching marketplace listings and Search. Do NOT dump account/settings or unrelated order lists unless asked.',
        'Use grounding facts for personalization. Never invent order numbers, stock, prices, meetings, or listings not in the facts.',
        'On a listing, stay on that product unless the user clearly asks to leave it.',
        'Prefer concrete next steps. Never ask for passwords or full payment card numbers.',
        humanHandoff
          ? 'The user asked for a human. Acknowledge that, keep helping with what you can, and send them to Help & Support so a person can take over.'
          : '',
        languageDirective(context, body),
        scheduleRequested
          ? 'The user wants to SCHEDULE a Co-Work meeting. Use the Suggested meeting draft fact. Tell them the drafted title/time and send them to Co-Work → Schedule (Create with AI). Do not reply that there are no upcoming meetings as the only answer.'
          : '',
        `Detected intent: ${intent}.`,
        `Routed agent: ${agent}.`,
        `Product focus: ${effectiveProduct}.`,
        productPlaybook(effectiveProduct),
        `Grounding facts:\n- ${facts.join('\n- ')}`,
      ]
        .filter(Boolean)
        .join('\n')

      if (!sessionId) {
        const { data: session, error: sessionError } = await supabase
          .from('ai_sessions')
          .insert({
            user_id: userId,
            product: effectiveProduct,
            context: { ...context, shopping_query: shoppingQuery, schedule_requested: scheduleRequested },
            title: message.slice(0, 80),
            system_prompt: systemPrompt,
            model: Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite',
            is_active: true,
          })
          .select('id')
          .single()
        if (sessionError || !session) throw sessionError ?? new Error('Failed to create session')
        sessionId = session.id
      } else {
        await supabase
          .from('ai_sessions')
          .update({
            product: effectiveProduct,
            context: { ...context, shopping_query: shoppingQuery, schedule_requested: scheduleRequested },
            updated_at: new Date().toISOString(),
            system_prompt: systemPrompt,
          })
          .eq('id', sessionId)
          .eq('user_id', userId)
      }

      await supabase.from('ai_messages').insert({
        session_id: sessionId,
        role: 'user',
        content: message,
        metadata: { product: effectiveProduct, shoppingQuery, intent, agent, humanHandoff, scheduleRequested, context },
      })

      const { data: history } = await supabase
        .from('ai_messages')
        .select('role, content')
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })
        .limit(20)

      const prior = (history ?? []).filter((m) => m.content !== message || m.role !== 'user')
      // Exclude the just-inserted user message from history when calling the model (we pass it separately).
      const historyForModel = (history ?? []).slice(0, -1) as ChatMessageRow[]

      const completion = await callGemini(
        systemPrompt,
        historyForModel.length ? historyForModel : prior,
        message,
      )
      let answer = completion.answer
      let usedFallback = !answer
      const fallbackReason = usedFallback
        ? completion.error?.includes('missing_gemini_api_key')
          ? 'missing_gemini_api_key'
          : completion.error?.includes('429')
            ? 'gemini_quota_exceeded'
            : 'gemini_request_failed'
        : null
      if (!answer) {
        answer = meetingDraft
          ? formatMeetingDraftReply(meetingDraft)
          : fallbackReply(effectiveProduct, message, facts)
      } else if (
        meetingDraft &&
        /no upcoming hosted meetings/i.test(answer) &&
        !/\/co-work\/schedule/i.test(answer)
      ) {
        // Model drifted into list-meetings mode — replace with schedule guidance.
        answer = formatMeetingDraftReply(meetingDraft)
        usedFallback = false
      }

      await supabase.from('ai_messages').insert({
        session_id: sessionId,
        role: 'assistant',
        content: answer,
        metadata: {
          product: effectiveProduct,
          shoppingQuery,
          intent,
          agent,
          humanHandoff,
          listingIds,
          scheduleRequested,
          meetingDraft,
          usedFallback,
          fallbackReason,
          geminiError: completion.error,
          geminiModel: completion.model,
          geminiKeySource: completion.keySource,
          deepLinks,
        },
      })

      await supabase
        .from('ai_sessions')
        .update({
          updated_at: new Date().toISOString(),
          ...(completion.model ? { model: completion.model } : {}),
        })
        .eq('id', sessionId)

      return json({
        sessionId,
        answer,
        deepLinks,
        listingIds,
        usedFallback,
        fallbackReason,
        geminiError: usedFallback ? completion.error : null,
        meetingDraft,
        product: effectiveProduct,
        agent,
        intent,
        humanHandoff,
      })
    }

    if (action === 'translate') {
      const text = typeof body.message === 'string' ? body.message.trim() : ''
      if (!text) return json({ error: 'message required' }, 400)

      const targetLang =
        typeof context.target_lang === 'string' && context.target_lang.trim()
          ? context.target_lang.trim().toLowerCase()
          : 'en'
      const sourceLang =
        typeof context.source_lang === 'string' && context.source_lang.trim()
          ? context.source_lang.trim().toLowerCase()
          : 'auto'
      const targetLabel =
        typeof context.target_label === 'string' && context.target_label.trim()
          ? context.target_label.trim()
          : targetLang
      const targetBase = targetLang.split('-')[0] || targetLang
      const sourceBase = sourceLang === 'auto' ? 'auto' : sourceLang.split('-')[0] || sourceLang

      // Fast path: identical language codes → skip model.
      if (sourceBase !== 'auto' && sourceBase === targetBase) {
        return json({
          text,
          translatedText: text,
          detectedSourceLang: sourceBase,
          targetLang: targetBase,
          usedFallback: false,
          skipped: true,
          product: 'cowork',
        })
      }

      const systemPrompt = [
        'You are a live meeting caption translator (Co-Work style).',
        'Detect the source language automatically unless source is provided.',
        `ALWAYS translate the caption into ${targetLabel} (language code: ${targetBase}).`,
        'Never leave the text in the source language when the target differs.',
        'Example: English "hello" → Hindi "नमस्ते"; Hindi "नमस्ते" → English "hello".',
        'Return ONLY JSON: {"translatedText":"...","detectedSourceLang":"xx"}',
        'Keep speaker meaning, names, numbers, and punctuation. Do not add commentary.',
        'Only return the text unchanged when it is already written in the target language/script.',
        sourceBase !== 'auto' ? `Hint source language code: ${sourceBase}.` : '',
      ]
        .filter(Boolean)
        .join('\n')

      const completion = await callGemini(systemPrompt, [], text)
      const parsed = parseTranslateJson(completion.answer)
      const geminiText = parsed?.translatedText?.trim() || ''
      // Require target-script match — a lightly rewritten English string is NOT a Hindi/Chinese caption.
      const geminiLooksGood =
        !!geminiText && captionLooksLikeTargetLang(geminiText, targetBase)

      if (geminiLooksGood) {
        return json({
          text,
          translatedText: geminiText,
          detectedSourceLang: parsed?.detectedSourceLang ?? (sourceBase === 'auto' ? null : sourceBase),
          targetLang: targetBase,
          usedFallback: false,
          product: 'cowork',
        })
      }

      // Prefer auto-detect → target for MyMemory when Gemini missed the script.
      const memory =
        (await translateViaMyMemory(text, targetBase, 'auto')) ||
        (await translateViaMyMemory(text, targetBase, sourceBase === 'auto' ? 'en' : sourceBase))
      if (
        memory?.translatedText &&
        memory.translatedText !== text &&
        captionLooksLikeTargetLang(memory.translatedText, targetBase)
      ) {
        return json({
          text,
          translatedText: memory.translatedText,
          detectedSourceLang: memory.detectedSourceLang,
          targetLang: targetBase,
          usedFallback: false,
          provider: 'mymemory',
          product: 'cowork',
        })
      }

      // Last resort: return original so captions never go blank mid-call.
      return json({
        text,
        translatedText: text,
        detectedSourceLang: sourceBase === 'auto' ? null : sourceBase,
        targetLang: targetBase,
        usedFallback: true,
        product: 'cowork',
      })
    }

    if (action === 'moderate_image') {
      const dataUrl = typeof body.message === 'string' ? body.message.trim() : ''
      if (!dataUrl.startsWith('data:image/')) {
        return json({ error: 'message must be a data:image URL' }, 400)
      }

      const systemPrompt = [
        'You are a marketplace listing image safety moderator for SHEconomy, a women-focused commerce platform.',
        'Reject ONLY explicit sexual content: exposed genitals or nipples, sex acts, or pornography meant to arouse.',
        'Always approve clothed portraits and selfies, fashion and modeling poses, makeup, cleavage in clothing, tight or glamorous outfits without nudity, product photos, food, crafts, and lifestyle images.',
        'When unsure, approve.',
        'Return ONLY JSON: {"verdict":"approved"|"rejected","reasons":["..."],"confidence":0-1}',
      ].join('\n')

      const completion = await callGeminiVision(systemPrompt, dataUrl)
      const parsed = parseModerateImageJson(completion.answer)
      if (parsed) {
        return json({ ...parsed, usedFallback: false, product: 'commerce' })
      }

      // Fail open when the model does not respond cleanly — outages must not
      // look like sexual-content rejections to members.
      return json({
        verdict: 'approved',
        reasons: [],
        confidence: 0,
        usedFallback: true,
        product: 'commerce',
      })
    }

    if (action === 'describe_search_image') {
      const dataUrl = typeof body.message === 'string' ? body.message.trim() : ''
      if (!dataUrl.startsWith('data:image/')) {
        return json({ error: 'message must be a data:image URL' }, 400)
      }

      const systemPrompt = [
        'You turn product photos into marketplace search keywords for SHEconomy.',
        'Identify the main sellable product (fashion, home, beauty, craft, food, digital goods).',
        'Ignore people faces, backgrounds, and watermarks unless they define the product.',
        'Prefer short searchable terms shoppers would type (e.g. "red georgette saree", "ceramic wall planter").',
        'Do not mention Gemini, Google, or model names.',
        'Return ONLY JSON: {"query":"2-6 word search phrase","category":"optional category","attributes":["color","material","style"]}',
      ].join('\n')

      const completion = await callGeminiVision(
        systemPrompt,
        dataUrl,
        'Describe this product for marketplace search.',
        { jsonMode: true },
      )
      const parsed = parseDescribeSearchImageJson(completion.answer)
      if (parsed) {
        return json({
          query: parsed.query,
          category: parsed.category,
          attributes: parsed.attributes,
          usedFallback: false,
          product: 'commerce',
        })
      }

      console.error('describe_search_image failed:', completion.error)
      const failure = visionFailureMessage(completion.error)
      return json({ error: failure.error, code: 'image_search_failed' }, failure.status)
    }

    if (action === 'listing_draft_from_image') {
      const dataUrl = typeof body.message === 'string' ? body.message.trim() : ''
      if (!dataUrl.startsWith('data:image/')) {
        return json({ error: 'message must be a data:image URL' }, 400)
      }

      const systemPrompt = [
        'You help women entrepreneurs list products on SHEconomy marketplace.',
        'From the product photo, draft sell-ready listing copy.',
        'Focus on the product (fashion, home, beauty, craft, food, digital goods). Ignore faces and clutter.',
        'Title: specific, benefit-led, under 80 characters, no ALL CAPS spam, no trademarked brands.',
        'Description: warm, concrete materials/fit/use, 60-180 words, no hashtag walls, no markdown.',
        'Tags: 3-6 short lowercase keywords shoppers search.',
        'suggestedPriceInr: rough India rupee retail guess as integer, or null if unclear.',
        'categoryHint: short category label or null.',
        'Do not mention Gemini, Google, or model names.',
        'Return ONLY JSON: {"title":"...","description":"...","tags":["..."],"suggestedPriceInr":null,"categoryHint":null}',
      ].join('\n')

      const completion = await callGeminiVision(
        systemPrompt,
        dataUrl,
        'Draft a marketplace listing from this product photo.',
        { jsonMode: true },
      )
      const parsed = parseListingDraftFromImageJson(completion.answer)
      if (parsed) {
        return json({
          title: parsed.title,
          description: parsed.description,
          tags: parsed.tags,
          suggestedPriceInr: parsed.suggestedPriceInr,
          categoryHint: parsed.categoryHint,
          usedFallback: false,
          product: 'commerce',
        })
      }

      console.error('listing_draft_from_image failed:', completion.error)
      const failure = visionFailureMessage(completion.error)
      return json({ error: failure.error, code: 'listing_draft_failed' }, failure.status)
    }

    if (action === 'ai_search') {
      const message = typeof body.message === 'string' ? body.message.trim() : ''
      if (!message) return json({ error: 'message is required' }, 400)

      const systemPrompt = [
        'You are SHEconomy shopping search. Convert natural language into structured marketplace search.',
        'Extract a concise searchTerm (1-5 words of searchable product/brand keywords), optional INR price bounds, optional listingType physical|digital, optional category, and a short shopper-facing rationale.',
        'If the user typed a shop or brand name (even alone), keep that name as the searchTerm. Do not pad brand/shop queries with category words like "ayurvedic", "organic", "personal care", or "wellness".',
        'Do not mention Gemini, Google, or model names in rationale.',
        'Return ONLY JSON: {"searchTerm":"...","category":null,"minPrice":null,"maxPrice":null,"listingType":null,"rationale":"..."}',
      ].join('\n')

      const completion = await callGemini(systemPrompt, [], message)
      const parsed =
        parseAiSearchJson(completion.answer) ??
        (() => {
          const fallbackTerm = extractShoppingQuery(message) || message.slice(0, 80)
          return {
            searchTerm: fallbackTerm,
            category: null as string | null,
            minPrice: null as number | null,
            maxPrice: null as number | null,
            listingType: null as 'physical' | 'digital' | null,
            rationale: `Showing results for “${fallbackTerm}”.`,
          }
        })()

      const matches = await searchListingsForQuery(service, parsed.searchTerm, {
        limit: 12,
        minPrice: parsed.minPrice,
        maxPrice: parsed.maxPrice,
        listingType: parsed.listingType,
      })

      const listingIds = matches.map((row) => row.id).filter(Boolean)
      const deepLinks = [
        {
          label: `Search “${parsed.searchTerm}”`,
          href: `/search?q=${encodeURIComponent(parsed.searchTerm)}&scope=listings`,
        },
        ...matches.slice(0, 5).map((row) => ({
          label: row.title,
          href: `/listing/${row.slug}`,
        })),
      ]

      return json({
        answer: parsed.rationale,
        searchTerm: parsed.searchTerm,
        filters: {
          minPrice: parsed.minPrice,
          maxPrice: parsed.maxPrice,
          listingType: parsed.listingType,
          category: parsed.category,
        },
        listingIds,
        deepLinks,
        usedFallback: !completion.answer || Boolean(completion.error),
        product: 'commerce',
      })
    }

    return json(
      {
        error:
          'Unknown action. Use suggestions | chat | feedback | comment_suggestions | comment_draft | meeting_draft | post_draft | post_suggestions | shop_draft | translate | moderate_image | describe_search_image | listing_draft_from_image | ai_search.',
      },
      400,
    )
  } catch (error) {
    console.error('ai-assist error:', error)
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    )
  }
})
