/**
 * Facebook-style celebration / wish GIF helpers for community comments.
 * Detects congrats/wishes while typing and maps them to a Giphy query
 * grounded in the post event/celebration context.
 */

import { isGifUrl, searchGifs, type GifResult } from '~/community/lib/giphy'

export type WishIntent =
  | 'congratulations'
  | 'birthday'
  | 'anniversary'
  | 'wedding'
  | 'new_job'
  | 'graduation'
  | 'good_luck'
  | 'thank_you'
  | 'well_done'

export type WishGifContext = {
  draftText?: string | null
  postType?: string | null
  eventTitle?: string | null
  celebrationTitle?: string | null
  content?: string | null
}

const GIF_URL_RE =
  /https?:\/\/(?:i\.giphy\.com|media\d*\.giphy\.com|giphy\.com|tenor\.com|media\.tenor\.com)\/[^\s]+/gi

export function detectWishIntent(ctx: WishGifContext): WishIntent | null {
  const hay = [
    ctx.draftText,
    ctx.celebrationTitle,
    ctx.eventTitle,
    ctx.content,
    ctx.postType,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (!hay.trim()) return null

  if (/\b(birthday|bday|happy birthday)\b/.test(hay)) return 'birthday'
  if (/\b(anniversary|years together)\b/.test(hay)) return 'anniversary'
  if (/\b(wedding|married|engagement|engaged)\b/.test(hay)) return 'wedding'
  if (/\b(graduat|convocation|degree)\b/.test(hay)) return 'graduation'
  if (/\b(new job|promotion|promoted|new role)\b/.test(hay)) return 'new_job'
  if (/\b(good luck|all the best|best of luck)\b/.test(hay)) return 'good_luck'
  if (/\b(thank you|thanks so much|grateful)\b/.test(hay)) return 'thank_you'
  if (/\b(well done|bravo|kudos)\b/.test(hay)) return 'well_done'
  if (
    /\b(congrat|congrats|celebrat|wish(ing)? you|so proud|proud of you)\b/.test(hay) ||
    (ctx.postType || '').toLowerCase() === 'celebration'
  ) {
    return 'congratulations'
  }

  // Typing a short wish opener should still unlock GIFs.
  const draft = (ctx.draftText ?? '').toLowerCase()
  if (
    /\b(congrat|congrats|happy birthday|best wishes|so proud|well done|good luck)\b/.test(draft)
  ) {
    if (/\bbirthday\b/.test(draft)) return 'birthday'
    if (/\bgood luck\b/.test(draft)) return 'good_luck'
    if (/\bwell done|bravo\b/.test(draft)) return 'well_done'
    return 'congratulations'
  }

  return null
}

/** True when we should surface celebration GIFs under the comment box. */
export function shouldShowWishGifs(ctx: WishGifContext): boolean {
  const draft = (ctx.draftText ?? '').replace(/\s+/g, ' ').trim()
  if (draft.length < 2) {
    // On celebration posts, always offer a light GIF strip even before typing.
    return (ctx.postType || '').toLowerCase() === 'celebration'
  }
  return detectWishIntent(ctx) != null
}

export function wishGifSearchQuery(ctx: WishGifContext): string {
  const intent = detectWishIntent(ctx) ?? 'congratulations'
  const occasion =
    (ctx.celebrationTitle || ctx.eventTitle || '').replace(/\s+/g, ' ').trim().slice(0, 40)

  const byIntent: Record<WishIntent, string> = {
    congratulations: occasion ? `congratulations ${occasion}` : 'congratulations celebration confetti',
    birthday: occasion ? `happy birthday ${occasion}` : 'happy birthday celebration cake',
    anniversary: occasion ? `anniversary ${occasion}` : 'happy anniversary celebration',
    wedding: 'wedding congratulations confetti',
    new_job: 'new job congratulations celebration',
    graduation: 'graduation congratulations celebration',
    good_luck: 'good luck you got this',
    thank_you: 'thank you heartfelt',
    well_done: 'well done applause celebration',
  }

  return byIntent[intent]
}

export async function fetchWishGifs(ctx: WishGifContext, limit = 8): Promise<GifResult[]> {
  const query = wishGifSearchQuery(ctx)
  const rows = await searchGifs(query, limit)
  return rows.slice(0, limit)
}

/** Pull GIF URLs out of comment body for Facebook-style inline rendering. */
export function extractCommentGifUrls(content: string): string[] {
  const matches = content.match(GIF_URL_RE) ?? []
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of matches) {
    const url = raw.replace(/[),.;]+$/g, '')
    if (!isGifUrl(url) || seen.has(url)) continue
    seen.add(url)
    out.push(url)
  }
  return out
}

export type StripCommentGifUrlsOptions = {
  /**
   * Live comment drafts must keep the spaces a member is typing. Trimming here
   * would feed a shorter controlled value back into the field and swallow the
   * spacebar on web, iOS, and Android.
   */
  preserveSpaces?: boolean
}

/** Comment text without trailing/embedded GIF URLs. */
export function stripCommentGifUrls(
  content: string,
  options?: StripCommentGifUrlsOptions,
): string {
  if (options?.preserveSpaces) {
    // Keep typed spaces. Replacing a GIF URL must not collapse the note around it.
    return content.replace(GIF_URL_RE, '').replace(/\r\n?/g, '\n')
  }

  return content
    .replace(GIF_URL_RE, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/** Draft note shown in the composer, with GIF URLs removed and spaces kept. */
export function commentDraftVisibleText(content: string): string {
  // The composer is a single-line field; drop only the newline used to park GIF URLs.
  return stripCommentGifUrls(content, { preserveSpaces: true }).replace(/\n+$/, '')
}

/** Keep attached celebration GIFs while the member edits the note. */
export function composeCommentDraft(note: string, gifUrls: string[]): string {
  if (gifUrls.length === 0) return note
  if (!note) return gifUrls.join('\n')
  return `${note}\n${gifUrls.join('\n')}`
}

/** Merge typed note + selected celebration GIF for posting. */
export function mergeCommentWithGif(draft: string, gifUrl: string): string {
  const text = stripCommentGifUrls(draft)
  const cleanGif = gifUrl.trim()
  if (!cleanGif) return text
  if (!text) return cleanGif
  return `${text}\n${cleanGif}`
}
