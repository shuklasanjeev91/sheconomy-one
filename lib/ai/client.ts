import { AI_NAME } from '~/config/brand'
import { parseAiAssistActions } from '~/lib/ai/assist-actions'
import { getAiLanguagePrefs, withAiLanguage } from '~/lib/ai/language'
import { routeSherpaAgent } from '~/lib/ai/orchestrator'
import { isGenericFallbackDraft } from '~/lib/ai/post-draft-guards'
import { invokeOwnedAssist } from '~/lib/ai/owned-service'
import { helpHref } from '~/lib/help/types'
import { safeDecodeURIComponent } from '~/lib/url/safe-decode'
import { supabase } from '~/lib/supabase'

/** Until the owned SHERPA host is redeployed, nudge the model via the user turn. */
function withListingPriceHint(message: string, context?: SendAiMessageParams['context']): string {
  const labeled =
    typeof context?.listing_price_label === 'string' ? context.listing_price_label.trim() : ''
  const price = context?.listing_price
  if (!labeled && (price == null || price === '')) return message
  const currency =
    typeof context?.listing_currency === 'string' && context.listing_currency.trim()
      ? context.listing_currency.trim()
      : 'INR'
  if (/\bcurrent listing price shown\b/i.test(message)) return message
  const shown = labeled || `${String(price)} ${currency}`
  return `${message}\n\n(Current listing price shown in the app: ${shown}.)`
}

function withLanguageReplyHint(message: string): string {
  const text = message.trim()
  if (!text) return message
  const prefs = getAiLanguagePrefs()
  if (!prefs.languageCode || prefs.languageCode === 'en') return text
  if (/\breply in\b/i.test(text)) return text
  return `${text}\n\n(Please reply in ${prefs.languageLabel}.)`
}

/** Live create-post drafts when owned CloudFront still returns the old template. */
async function invokeEdgeAssist<T>(
  body: Record<string, unknown>,
  options?: { timeoutMs?: number },
): Promise<T> {
  const timeoutMs = options?.timeoutMs ?? 25_000
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer =
    controller && typeof setTimeout === 'function'
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null

  try {
    const invokePromise = supabase.functions.invoke('ai-assist', {
      body: withAiLanguage(body),
      ...(controller ? { signal: controller.signal } : {}),
    })
    const raced =
      timer == null
        ? await invokePromise
        : await Promise.race([
            invokePromise,
            new Promise<never>((_, reject) => {
              setTimeout(
                () =>
                  reject(new Error(`${AI_NAME} timed out. Tap Write with SHERPA to try again.`)),
                timeoutMs,
              )
            }),
          ])
    const { data, error } = raced
    if (error) {
      const msg = error.message || ''
      if (/abort|timed?\s*out/i.test(msg)) {
        throw new Error(`${AI_NAME} timed out. Tap Write with SHERPA to try again.`)
      }
      // FunctionsFetchError — network/CORS/boot failure; keep message short for toast + fallback.
      if (/Failed to send a request to the Edge Function/i.test(msg)) {
        throw new Error(`${AI_NAME} could not reach the draft service. Try again.`)
      }
      throw new Error(msg || `${AI_NAME} is unavailable right now.`)
    }
    const payload = data as { error?: string } | null
    if (payload && typeof payload === 'object' && payload.error) {
      throw new Error(String(payload.error))
    }
    return data as T
  } catch (err) {
    if (err instanceof Error && /abort|timed?\s*out/i.test(err.message)) {
      throw new Error(`${AI_NAME} timed out. Tap Write with SHERPA to try again.`)
    }
    throw err
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function isUnusablePostDraftContent(content: string, prompt: string): boolean {
  const body = content.trim()
  if (!body) return true
  if (isGenericFallbackDraft(body)) return true
  if (prompt && body === prompt.trim()) return true
  if (/you are sherpa writing/i.test(body)) return true
  if (/member notes\s*\/\s*topic:/i.test(body)) return true
  return false
}

import type {
  AiFeedbackParams,
  AiSearchParams,
  AiSearchResult,
  AiSuggestion,
  CommentDraftParams,
  CommentDraftResult,
  CommentSuggestionParams,
  DescribeSearchImageParams,
  DescribeSearchImageResult,
  FetchAiSuggestionsParams,
  ListingDraftFromImageParams,
  ListingDraftFromImageResult,
  MeetingDraftParams,
  MeetingDraftResult,
  PostDraftParams,
  PostDraftResult,
  PostSuggestionChip,
  WritingIssue,
  SendAiMessageParams,
  SendAiMessageResult,
  ShopDraftParams,
  ShopDraftResult,
} from '~/lib/ai/types'

export type {
  AiSearchResult,
  DescribeSearchImageResult,
  ListingDraftFromImageResult,
} from '~/lib/ai/types'

async function invokeAiAssist<T>(body: Record<string, unknown>): Promise<T> {
  try {
    const owned = await invokeOwnedAssist<T>(body)
    if (owned) return owned
  } catch (ownedError) {
    const action = String(body.action ?? '')
    if (action !== 'chat' && action !== 'ai_search') throw ownedError
    try {
      return await invokeEdgeAssist<T>(body)
    } catch {
      throw ownedError
    }
  }
  if (String(body.action ?? '') === 'chat' || String(body.action ?? '') === 'ai_search') {
    return invokeEdgeAssist<T>(body)
  }
  throw new Error(`${AI_NAME} is unavailable right now.`)
}

function listingSlugsFromDeepLinks(links: Array<{ href?: string | null }>): string[] {
  const slugs: string[] = []
  for (const link of links) {
    const match = String(link.href ?? '').match(/\/listing\/([^/?#]+)/)
    const slug = match?.[1] ? safeDecodeURIComponent(match[1], match[1]).trim() : ''
    if (slug && !slugs.includes(slug)) slugs.push(slug)
  }
  return slugs.slice(0, 4)
}

async function listingIdsFromDeepLinks(links: Array<{ href?: string | null }>): Promise<string[]> {
  const slugs = listingSlugsFromDeepLinks(links)
  if (!slugs.length) return []
  const { data } = await supabase.from('listings').select('id, slug').in('slug', slugs).eq('is_active', true)
  if (!data?.length) return []
  const bySlug = new Map(data.map((row) => [String(row.slug), String(row.id)]))
  return slugs.map((slug) => bySlug.get(slug)).filter((id): id is string => Boolean(id)).slice(0, 4)
}

/** Reject server-side template replies — the product always uses live SHERPA. */
function requireSherpaDraft<T extends { usedFallback?: boolean }>(result: T): T {
  if (result.usedFallback) {
    throw new Error(`${AI_NAME} could not generate a response. Try again in a moment.`)
  }
  return result
}

export async function fetchAiSuggestions(
  params: FetchAiSuggestionsParams,
): Promise<AiSuggestion[]> {
  const result = await invokeAiAssist<{ suggestions?: AiSuggestion[] }>({
    action: 'suggestions',
    product: params.product,
    contextPage: params.contextPage,
  })
  return Array.isArray(result.suggestions) ? result.suggestions : []
}

export async function sendAiMessage(params: SendAiMessageParams): Promise<SendAiMessageResult> {
  const route = routeSherpaAgent(params.message, params.product, params.contextPage)
  const result = await invokeAiAssist<SendAiMessageResult>({
    action: 'chat',
    product: params.product,
    message: withLanguageReplyHint(withListingPriceHint(params.message, params.context)),
    sessionId: params.sessionId ?? null,
    contextPage: params.contextPage,
    context: {
      ...(params.context ?? {}),
      sherpa_agent: route.family,
      sherpa_specialist: route.agent,
      human_handoff: route.humanHandoff,
      time_zone:
        (typeof params.context?.time_zone === 'string' && params.context.time_zone) ||
        (typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : 'Asia/Kolkata'),
    },
  })

  if (!result?.sessionId || !result.answer) {
    throw new Error('Empty response from SHERPA.')
  }

  const deepLinks = Array.isArray(result.deepLinks) ? [...result.deepLinks] : []
  const humanHandoff = Boolean(result.humanHandoff) || route.humanHandoff
  if (humanHandoff && !deepLinks.some((link) => String(link.href ?? '').startsWith('/help'))) {
    deepLinks.unshift({
      label: 'Talk to support',
      href: helpHref(params.product === 'shop' ? 'shop' : params.product === 'account' ? '' : params.product),
    })
  }

  const listingIds = Array.isArray(result.listingIds)
    ? result.listingIds.map((id) => String(id)).filter(Boolean).slice(0, 4)
    : []
  const resolvedListingIds = listingIds.length ? listingIds : await listingIdsFromDeepLinks(deepLinks)

  return {
    ...result,
    deepLinks,
    listingIds: resolvedListingIds,
    actions: parseAiAssistActions((result as { actions?: unknown }).actions),
    usedFallback: Boolean(result.usedFallback),
    agent: typeof result.agent === 'string' && result.agent ? result.agent : route.agent,
    intent: typeof result.intent === 'string' ? result.intent : route.family,
    humanHandoff,
  }
}

export async function sendAiSuggestionFeedback(params: AiFeedbackParams): Promise<void> {
  await invokeAiAssist<{ ok?: boolean }>({
    action: 'feedback',
    suggestionId: params.suggestionId,
    helpful: params.helpful !== false,
    message: params.message,
  })
}

/** Short lines for the open chat: a greeting, or a reply to the latest message. */
export async function fetchChatSuggestions(params: {
  peerName?: string | null
  latestMessage?: string | null
  draftText?: string | null
}): Promise<string[]> {
  const draft = (params.draftText ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
  const result = await invokeAiAssist<{ suggestions?: string[] }>({
    action: 'chat_suggestions',
    product: 'chat',
    context: {
      peer_name: params.peerName?.trim() || null,
      latest_message: params.latestMessage?.trim() || null,
      draft_text: draft || null,
    },
  })
  if (!result || !Array.isArray(result.suggestions)) return []
  return result.suggestions.map((line) => String(line).trim()).filter(Boolean).slice(0, 3)
}

function commentAssistContext(params: CommentSuggestionParams | CommentDraftParams) {
  const existing = (params.existingComments ?? [])
    .map((row) => ({
      author_name: row.authorName?.trim() || null,
      content: String(row.content ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160),
    }))
    .filter((row) => row.content.length >= 8)
    .slice(0, 5)

  const promptFallback =
    'prompt' in params && typeof params.prompt === 'string' ? params.prompt : ''
  const draftText = (params.draftText ?? promptFallback)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)

  return {
    post_type: params.postType ?? null,
    post_content: params.content ?? null,
    author_name: params.authorName ?? null,
    post_author_name: params.postAuthorName ?? null,
    event_title: params.eventTitle ?? null,
    celebration_title: params.celebrationTitle ?? null,
    product_title: params.productTitle ?? null,
    shop_name: params.shopName ?? null,
    article_title: params.articleTitle ?? null,
    has_media: Boolean(params.hasMedia),
    image_url: params.imageUrl ?? null,
    has_video: Boolean(params.hasVideo),
    parent_comment: params.parentComment ?? null,
    existing_comments: existing.length ? existing : null,
    draft_text: draftText || null,
  }
}

function defaultCommentDraftMessage(params: CommentDraftParams): string {
  const reply = (params.parentComment ?? '').trim()
  if (reply) {
    return 'As a peer in this thread, write a warm LinkedIn-style suggested reply. Keep it conversational and tap-to-post. Engage their point. Do not speak as the post author.'
  }
  return 'As a peer on the feed, write a warm LinkedIn-style suggested comment. Keep it conversational and tap-to-post, grounded in the post (and recent comments if any).'
}

/** Professional comment starters for a community post or reply. */
export async function fetchCommentSuggestions(
  params: CommentSuggestionParams,
): Promise<string[]> {
  const requestBody = {
    action: 'comment_suggestions',
    product: 'community',
    context: commentAssistContext(params),
  }
  // Edge first so reply-aware prompts ship with the function; owned host is fallback.
  let result: { suggestions?: string[] }
  try {
    result = await invokeEdgeAssist<{ suggestions?: string[] }>(requestBody, {
      timeoutMs: 12_000,
    })
  } catch {
    result = await invokeAiAssist<{ suggestions?: string[] }>(requestBody)
  }
  return Array.isArray(result.suggestions)
    ? result.suggestions.map((s) => String(s).trim()).filter(Boolean)
    : []
}

/** Write or polish a community comment with SHERPA (edge Gemini, owned fallback). */
export async function draftCommentWithAi(
  params: CommentDraftParams,
): Promise<CommentDraftResult> {
  const prompt = (params.prompt ?? '').trim()
  const requestBody = {
    action: 'comment_draft',
    product: 'community',
    message: withLanguageReplyHint(prompt || defaultCommentDraftMessage(params)),
    context: commentAssistContext(params),
  }

  let draft: CommentDraftResult
  try {
    draft = await invokeEdgeAssist<CommentDraftResult>(requestBody, { timeoutMs: 28_000 })
  } catch (edgeErr) {
    try {
      draft = await invokeAiAssist<CommentDraftResult>(requestBody)
    } catch {
      if (edgeErr instanceof Error) throw edgeErr
      throw new Error(`${AI_NAME} could not draft this comment. Try again.`)
    }
  }

  requireSherpaDraft(draft)
  const content = String(draft.content ?? '').trim()
  if (!content || content.length < 12) {
    throw new Error(`${AI_NAME} could not draft this comment. Try again.`)
  }
  return { content: content.slice(0, 500), usedFallback: false }
}

/** Natural-language natural-language meeting draft for Co-Work schedule. */
export async function draftMeetingWithAi(
  params: MeetingDraftParams,
): Promise<MeetingDraftResult> {
  const result = await invokeAiAssist<MeetingDraftResult>({
    action: 'meeting_draft',
    product: 'cowork',
    message: withLanguageReplyHint(params.prompt),
    context: {
      time_zone: params.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  })

  const draft = {
    title: String(result.title ?? '').trim(),
    description: String(result.description ?? '').trim(),
    scheduledAt: typeof result.scheduledAt === 'string' ? result.scheduledAt : null,
    maxParticipants:
      typeof result.maxParticipants === 'number' && Number.isFinite(result.maxParticipants)
        ? result.maxParticipants
        : null,
    agenda: Array.isArray(result.agenda)
      ? result.agenda.map((item) => String(item).trim()).filter(Boolean)
      : [],
    usedFallback: Boolean(result.usedFallback),
  }
  requireSherpaDraft(draft)
  if (!draft.title.trim()) {
    throw new Error(`${AI_NAME} could not draft this meeting. Try again.`)
  }
  return { ...draft, usedFallback: false }
}

/** Shop name + description ideas for seller onboarding — live SHERPA only. */
export async function draftShopWithAi(params: ShopDraftParams = {}): Promise<ShopDraftResult> {
  const result = await invokeAiAssist<ShopDraftResult>({
    action: 'shop_draft',
    product: 'shop',
    message: withLanguageReplyHint(
      params.prompt?.trim() ||
        'Suggest shop names and a short description for a women-owned storefront',
    ),
    context: {
      categories: Array.isArray(params.categories) ? params.categories : [],
      current_name: params.currentName?.trim() || null,
      current_description: params.currentDescription?.trim() || null,
    },
  })

  requireSherpaDraft(result)

  const names = Array.isArray(result.names)
    ? result.names
        .map((name) => String(name).trim())
        .filter((name) => name.length >= 2 && name.length <= 200)
    : []

  if (!names.length) {
    throw new Error(`${AI_NAME} could not suggest shop ideas. Try again in a moment.`)
  }

  return {
    names: names.slice(0, 6),
    description: String(result.description ?? '').trim().slice(0, 1000),
    usedFallback: false,
  }
}

/** Professional post draft for community compose (web + native). */
export async function draftPostWithAi(params: PostDraftParams): Promise<PostDraftResult> {
  const prompt = params.prompt.trim()
  if (!prompt && !(params.photoCount || params.videoCount || params.link?.url)) {
    throw new Error('Add a note, photo, video, or link before drafting.')
  }

  const requestBody = {
    action: 'post_draft',
    product: 'community',
    // Member topic only — drafting rules live in server/system context to avoid prompt echo.
    message: withLanguageReplyHint(
      prompt || 'Write a complete community post for the attached media and/or link.',
    ),
    context: {
      compose_mode: params.mode ?? 'text',
      photo_count: params.photoCount ?? 0,
      video_count: params.videoCount ?? 0,
      link: params.link ?? null,
      member_name: params.memberName?.trim() || null,
      headline: params.headline?.trim() || null,
      location: params.location?.trim() || null,
      occupation: params.occupation?.trim() || null,
      research_topic: true,
      expand_notes: true,
      draft_style: 'complete_ready_to_publish',
      require_paragraphs: true,
      forbid_prompt_echo: true,
    },
  }

  const normalize = (row: PostDraftResult): PostDraftResult => ({
    title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : null,
    content: String(row.content ?? '').trim(),
    usedFallback: Boolean(row.usedFallback),
  })

  // Prefer edge Gemini; fall back to owned SHERPA when the edge worker/network fails.
  let draft: PostDraftResult
  try {
    draft = normalize(await invokeEdgeAssist<PostDraftResult>(requestBody, { timeoutMs: 45_000 }))
  } catch (edgeErr) {
    try {
      draft = normalize(await invokeAiAssist<PostDraftResult>(requestBody))
    } catch {
      if (edgeErr instanceof Error) throw edgeErr
      throw new Error(`${AI_NAME} could not draft this post. Try again.`)
    }
  }

  requireSherpaDraft(draft)
  const withoutTags = draft.content
    .replace(/#[\w\u00C0-\u024F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (
    !draft.content.trim() ||
    isUnusablePostDraftContent(draft.content, prompt) ||
    withoutTags.length < 120
  ) {
    throw new Error(`${AI_NAME} could not draft this post. Try again.`)
  }
  return { ...draft, usedFallback: false }
}

/** Short original post starters for the composer. Empty when SHERPA has none. */
export async function fetchPostSuggestions(params?: {
  mode?: string | null
  memberName?: string | null
  headline?: string | null
  location?: string | null
  prompt?: string | null
  photoCount?: number
  videoCount?: number
  link?: { url: string; title?: string | null } | null
}): Promise<PostSuggestionChip[]> {
  const result = await invokeAiAssist<{ suggestions?: PostSuggestionChip[] }>({
    action: 'post_suggestions',
    product: 'community',
    context: {
      compose_mode: params?.mode ?? 'text',
      member_name: params?.memberName ?? null,
      headline: params?.headline ?? null,
      location: params?.location ?? null,
      // Topic hint only — full drafts belong in post_draft, not chip labels.
      prompt: (params?.prompt ?? '').trim().slice(0, 160),
      photo_count: params?.photoCount ?? 0,
      video_count: params?.videoCount ?? 0,
      link: params?.link ?? null,
      suggestion_style: 'short_labels_full_drafts',
    },
  })
  if (!Array.isArray(result.suggestions)) return []
  return result.suggestions
    .map((row) => ({
      label: String(row?.label ?? '').trim(),
      draft: String(row?.draft ?? '').trim(),
    }))
    .filter((row) => row.label && row.draft)
    .slice(0, 4)
}

/** Spell and grammar issues for a sentence the member is still editing. */
export async function fetchWritingIssues(text: string): Promise<WritingIssue[]> {
  const result = await invokeAiAssist<{ issues?: WritingIssue[] }>({
    action: 'writing_check',
    product: 'community',
    message: text,
  })
  if (!Array.isArray(result.issues)) return []
  return result.issues
    .map((row) => ({
      start: Number(row?.start),
      end: Number(row?.end),
      type: row?.type === 'grammar' ? ('grammar' as const) : ('spelling' as const),
      message: String(row?.message ?? '').trim(),
      suggestions: Array.isArray(row?.suggestions)
        ? row.suggestions.map((item) => String(item ?? '').trim()).filter(Boolean)
        : [],
    }))
    .filter(
      (row) =>
        Number.isFinite(row.start) &&
        Number.isFinite(row.end) &&
        row.end > row.start &&
        row.end <= text.length &&
        row.suggestions.length > 0,
    )
    .slice(0, 8)
}

/** Turn a product photo into marketplace search keywords. */
export async function describeSearchImage(
  params: DescribeSearchImageParams,
): Promise<DescribeSearchImageResult> {
  const result = await invokeAiAssist<DescribeSearchImageResult>({
    action: 'describe_search_image',
    product: 'commerce',
    message: params.dataUrl,
  })

  const query = String(result.query ?? '').trim()
  if (!query) {
    throw new Error('Could not identify the product. Try another photo.')
  }

  return {
    query,
    category:
      typeof result.category === 'string' && result.category.trim()
        ? result.category.trim()
        : null,
    attributes: Array.isArray(result.attributes)
      ? result.attributes.map((item) => String(item).trim()).filter(Boolean).slice(0, 8)
      : [],
    usedFallback: Boolean(result.usedFallback),
  }
}

/** Draft listing title, description, tags, and price hint from a product photo. */
export async function draftListingFromImage(
  params: ListingDraftFromImageParams,
): Promise<ListingDraftFromImageResult> {
  let result: ListingDraftFromImageResult
  try {
    result = await invokeAiAssist<ListingDraftFromImageResult>({
      action: 'listing_draft_from_image',
      product: 'commerce',
      message: params.dataUrl,
    })
  } catch (error) {
    const raw =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : error && typeof error === 'object' && 'message' in error
            ? String((error as { message?: unknown }).message ?? '')
            : ''
    if (/sign in/i.test(raw)) throw error instanceof Error ? error : new Error(raw)
    if (/too large/i.test(raw)) throw new Error('That photo is too large. Use a smaller image.')
    if (/add a product photo/i.test(raw)) throw new Error('Add a product photo first.')
    throw new Error("Couldn't read this photo. Try a clearer product picture.")
  }

  const title = String(result.title ?? '').trim()
  const description = String(result.description ?? '').trim()
  if (!title || !description) {
    throw new Error("Couldn't read this photo. Try a clearer product picture.")
  }

  const priceRaw = result.suggestedPriceInr
  const suggestedPriceInr =
    typeof priceRaw === 'number' && Number.isFinite(priceRaw) && priceRaw > 0
      ? Math.round(priceRaw)
      : null

  return {
    title: title.slice(0, 120),
    description: description.slice(0, 4000),
    tags: Array.isArray(result.tags)
      ? result.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 8)
      : [],
    suggestedPriceInr,
    priceNote: String(result.priceNote ?? '').trim(),
    categoryHint:
      typeof result.categoryHint === 'string' && result.categoryHint.trim()
        ? result.categoryHint.trim()
        : null,
    metaTitle: String(result.metaTitle ?? '').trim().slice(0, 60),
    metaDescription: String(result.metaDescription ?? '').trim().slice(0, 160),
    usedFallback: Boolean(result.usedFallback),
  }
}

/** Natural-language product search with structured filters + listing hits. */
export async function searchWithAi(params: AiSearchParams): Promise<AiSearchResult> {
  const location = params.location?.trim()
  const route = routeSherpaAgent(params.message, params.product ?? 'commerce')
  const result = await invokeAiAssist<AiSearchResult>({
    action: 'ai_search',
    product: params.product ?? (route.family === 'chat_cowork' ? 'class' : route.family === 'community' ? 'community' : 'commerce'),
    message: params.message,
    context: {
      ...(location ? { location } : {}),
      sherpa_agent: route.family,
      sherpa_specialist: route.agent,
    },
  })

  const searchTerm = String(result.searchTerm ?? '').trim() || params.message.trim()
  const filters = result.filters && typeof result.filters === 'object' ? result.filters : {}

  return {
    answer: String(result.answer ?? '').trim() || `Showing results for “${searchTerm}”.`,
    searchTerm,
    filters: {
      minPrice:
        typeof filters.minPrice === 'number' && Number.isFinite(filters.minPrice)
          ? filters.minPrice
          : null,
      maxPrice:
        typeof filters.maxPrice === 'number' && Number.isFinite(filters.maxPrice)
          ? filters.maxPrice
          : null,
      listingType:
        filters.listingType === 'physical' || filters.listingType === 'digital'
          ? filters.listingType
          : null,
      category:
        typeof filters.category === 'string' && filters.category.trim()
          ? filters.category.trim()
          : null,
    },
    listingIds: Array.isArray(result.listingIds)
      ? result.listingIds.map((id) => String(id)).filter(Boolean).slice(0, 24)
      : [],
    groups: Array.isArray(result.groups)
      ? result.groups
          .map((group) => ({
            label: String(group?.label ?? '').trim(),
            listingIds: Array.isArray(group?.listingIds)
              ? group.listingIds.map((id) => String(id)).filter(Boolean).slice(0, 8)
              : [],
          }))
          .filter((group) => group.label && group.listingIds.length > 0)
      : [],
    resultKind: (
      [
        'listing',
        'person',
        'shop',
        'job',
        'program',
        'post',
        'company',
        'event',
        'meeting',
        'help',
      ] as const
    ).includes(result.resultKind)
      ? result.resultKind
      : 'listing',
    entityIds: Array.isArray(result.entityIds)
      ? result.entityIds.map((id) => String(id)).filter(Boolean).slice(0, 24)
      : [],
    hits: Array.isArray(result.hits)
      ? result.hits
          .map((hit) => ({
            id: String(hit?.id ?? ''),
            kind: String(hit?.kind ?? ''),
            title: String(hit?.title ?? ''),
            subtitle: String(hit?.subtitle ?? ''),
            href: String(hit?.href ?? ''),
          }))
          .filter((hit) => hit.id && hit.title && hit.href)
          .slice(0, 24)
      : [],
    deepLinks: Array.isArray(result.deepLinks) ? result.deepLinks : [],
    usedFallback: Boolean(result.usedFallback),
  }
}
