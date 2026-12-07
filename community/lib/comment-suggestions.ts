/**
 * LinkedIn-style comment starters for posts and replies.
 * Instant UI chips; AI refines via `comment_suggestions`.
 * Reply mode addresses the comment as a peer — never as the post author.
 *
 * Tone goals (match LinkedIn AI comments):
 * - Conversational, warm, tap-to-post
 * - Refresh as the member types — chips stay related to the draft
 * - Specific to the post/thread without inventing private facts
 */

export type CommentThreadSnippet = {
  authorName?: string | null
  content: string
}

export type CommentSuggestionContext = {
  postType?: string | null
  content?: string | null
  /** Person the suggestion addresses (post author, or commenter when replying). */
  authorName?: string | null
  /** Original post author — kept when suggesting a reply to a comment. */
  postAuthorName?: string | null
  eventTitle?: string | null
  celebrationTitle?: string | null
  productTitle?: string | null
  shopName?: string | null
  articleTitle?: string | null
  hasMedia?: boolean
  imageUrl?: string | null
  hasVideo?: boolean
  parentComment?: string | null
  /** Recent comments on the post (and sibling replies) for thread-aware chips. */
  existingComments?: CommentThreadSnippet[] | null
  /** Live text in the comment box — chips refresh to stay related. */
  draftText?: string | null
}

/** Bump when prompt/local copy changes so in-memory AI chip caches invalidate. */
export const COMMENT_SUGGESTION_ASSIST_VERSION = 7

const STOP_TOKENS = new Set([
  'this',
  'that',
  'with',
  'from',
  'have',
  'been',
  'what',
  'when',
  'where',
  'your',
  'you',
  'about',
  'really',
  'just',
  'very',
  'love',
  'thanks',
  'thank',
  'great',
  'good',
  'nice',
  'post',
  'comment',
  'reply',
  'would',
  'could',
  'should',
  'here',
  'there',
  'more',
  'also',
  'into',
  'than',
  'them',
  'they',
  'their',
])

export function commentSuggestionContextKey(ctx: CommentSuggestionContext): string {
  return JSON.stringify({
    v: COMMENT_SUGGESTION_ASSIST_VERSION,
    postType: ctx.postType ?? null,
    content: ctx.content?.slice(0, 500) ?? null,
    authorName: ctx.authorName ?? null,
    postAuthorName: ctx.postAuthorName ?? null,
    eventTitle: ctx.eventTitle ?? null,
    celebrationTitle: ctx.celebrationTitle ?? null,
    productTitle: ctx.productTitle ?? null,
    shopName: ctx.shopName ?? null,
    articleTitle: ctx.articleTitle ?? null,
    hasMedia: Boolean(ctx.hasMedia),
    imageUrl: ctx.imageUrl ?? null,
    hasVideo: Boolean(ctx.hasVideo),
    parentComment: ctx.parentComment?.slice(0, 500) ?? null,
    existingComments: (ctx.existingComments ?? [])
      .slice(0, 5)
      .map((row) => ({
        authorName: row.authorName ?? null,
        content: row.content.slice(0, 160),
      })),
    // Bucket draft so tiny keystrokes still refresh without thrashing every char.
    draftText: draftBucket(ctx.draftText),
  })
}

function draftBucket(text?: string | null): string | null {
  const clean = normalizeDraft(text)
  if (!clean) return null
  if (clean.length <= 12) return clean.toLowerCase()
  // Collapse to ~12-char buckets so AI refetch is ~every few words.
  return clean.slice(0, Math.min(clean.length, 80)).toLowerCase()
}

export function normalizeDraft(text?: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

function firstName(name?: string | null) {
  const trimmed = name?.trim()
  if (!trimmed) return null
  return trimmed.split(/\s+/)[0] ?? trimmed
}

/** Short phrase from post/comment text for grounded local chips. */
export function shortContentPhrase(text?: string | null, maxWords = 8): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const sentence = clean.split(/[.!?\n]/)[0]?.trim() || clean
  const words = sentence.split(/\s+/).filter(Boolean)
  const phrase = words.slice(0, maxWords).join(' ').replace(/^["'“”]+|["'“”]+$/g, '')
  if (phrase.length > 56) return `${phrase.slice(0, 55).trim()}…`
  return phrase
}

function meaningfulTokens(text: string): string[] {
  return text
    .toLowerCase()
    .match(/[a-z0-9']{3,}/g)
    ?.filter((token) => !STOP_TOKENS.has(token)) ?? []
}

function sharesTokens(a: string, b: string): boolean {
  const left = new Set(meaningfulTokens(a))
  if (!left.size) return false
  return meaningfulTokens(b).some((token) => left.has(token))
}

function isNearEcho(chip: string, draft: string): boolean {
  const a = chip.toLowerCase()
  const b = draft.toLowerCase()
  if (!b) return false
  if (a === b) return true
  // Never keep chips that paste/concatenate the live draft as a prefix/suffix.
  if (b.length >= 4 && (a.startsWith(b) || a.endsWith(b))) return true
  if (a.length >= 4 && (b.startsWith(a) || b.endsWith(a))) return true
  if (
    (a.includes(b) || b.includes(a)) &&
    Math.abs(a.length - b.length) < 24 &&
    Math.min(a.length, b.length) >= 10
  ) {
    return true
  }
  return false
}

/** Drop chips that merely echo the live draft. */
export function filterCommentSuggestionChips(chips: string[], draft?: string | null): string[] {
  const seed = normalizeDraft(draft)
  const seen = new Set<string>()
  const out: string[] = []
  for (const row of chips) {
    const clean = row.replace(/\s+/g, ' ').trim()
    if (!clean || clean.length > 140) continue
    if (seed && isNearEcho(clean, seed)) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(clean)
  }
  return out
}

function uniqueLines(rows: string[], max = 4): string[] {
  return filterCommentSuggestionChips(rows).slice(0, max)
}

/**
 * LinkedIn-style related alternatives from draft intent.
 * Never concatenates/pastes the typed draft into the chip.
 */
function draftRelatedSuggestions(ctx: CommentSuggestionContext, draft: string): string[] {
  const seed = normalizeDraft(draft)
  if (seed.length < 2 || seed.length > 140) return []

  const name = firstName(ctx.authorName)
  const parent = normalizeDraft(ctx.parentComment)
  const isReply = Boolean(parent)
  const occasion = (ctx.celebrationTitle || ctx.eventTitle || '').trim()
  const postPhrase = shortContentPhrase(parent || ctx.content, 4)
  const topic = meaningfulTokens(seed).slice(0, 3).join(' ')
  const lower = seed.toLowerCase()

  // Wish / congratulations — Facebook+LinkedIn style complete messages.
  if (/\b(congrat|congrats|celebrat|wish(ing)? you|so proud|proud of you)\b/.test(lower)) {
    return uniqueLines([
      occasion
        ? `Congratulations on ${occasion}! This is so well deserved.`
        : name
          ? `Congratulations, ${name}! So happy for you.`
          : 'Congratulations! This is so well deserved.',
      'Celebrating with you — what a wonderful milestone!',
      'Wishing you every success ahead. Keep shining!',
      name ? `So proud of you, ${name}. Cheers to this win!` : 'So proud of you. Cheers to this win!',
    ])
  }
  if (/\b(birthday|happy birthday|bday)\b/.test(lower)) {
    return uniqueLines([
      name ? `Happy birthday, ${name}! Hope your day is wonderful.` : 'Happy birthday! Hope your day is wonderful.',
      'Wishing you a year filled with joy and wins.',
      'Have an amazing celebration — you deserve it!',
    ])
  }
  if (/\b(good luck|all the best|best of luck)\b/.test(lower)) {
    return uniqueLines([
      'All the best — you’ve got this!',
      name ? `Rooting for you, ${name}. Go shine!` : 'Rooting for you. Go shine!',
      'Sending good luck and confidence your way.',
    ])
  }
  if (/\b(thank you|thanks so much|grateful)\b/.test(lower)) {
    return uniqueLines([
      'Thank you for sharing this with the community.',
      name ? `Really grateful for this, ${name}.` : 'Really grateful you put this out there.',
      'This helped a lot — thank you!',
    ])
  }

  const asking =
    /\?/.test(seed) || /^(how|what|why|when|where|who|can|do|does|is|are)\b/i.test(seed)

  if (asking) {
    return uniqueLines([
      topic
        ? `Curious about ${topic} — would love your take.`
        : 'Curious to hear more on this.',
      name
        ? `${name}, what’s been the biggest lesson here so far?`
        : 'What’s been the biggest lesson here so far?',
      postPhrase
        ? `How does this connect with ${postPhrase}?`
        : 'What would you try differently next time?',
    ])
  }

  if (!topic) {
    return uniqueLines([
      name
        ? `This really resonates, ${name} — thank you for sharing.`
        : 'This really resonates — thank you for sharing.',
      'Love the honesty here. What’s been the biggest takeaway?',
      isReply
        ? 'Thanks for adding this — it really helps the thread.'
        : 'Saving this to come back to.',
    ])
  }

  // Related complete comments about the typed topic — never draft + filler glue.
  return uniqueLines([
    `Really appreciate this take on ${topic}.`,
    name
      ? `Love how clearly you framed ${topic}, ${name}.`
      : `Love how clearly ${topic} comes through here.`,
    postPhrase
      ? `This hit home around ${topic} — especially with ${postPhrase}.`
      : `This hit home around ${topic}. What sparked it?`,
    isReply
      ? `Great point on ${topic}. How did you figure that out?`
      : `Curious to learn more about ${topic}.`,
  ])
}

function replyLocalSuggestions(ctx: CommentSuggestionContext): string[] {
  const name = firstName(ctx.authorName)
  const parent = (ctx.parentComment ?? '').replace(/\s+/g, ' ').trim()
  const isQuestion = /\?/.test(parent)
  const focus = shortContentPhrase(parent, 5)
  // Skip stuffing whole questions / soft openers into “about X”.
  const focusUsable =
    Boolean(focus) &&
    !isQuestion &&
    !/^(love|thanks|thank|great|this|that|so|really|nice)\b/i.test(focus)

  return uniqueLines([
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
  ])
}

function groundedPostSuggestions(ctx: CommentSuggestionContext): string[] {
  const name = firstName(ctx.authorName)
  const phrase = shortContentPhrase(ctx.content, 6)
  const recent = (ctx.existingComments ?? [])
    .map((row) => shortContentPhrase(row.content, 4))
    .filter(Boolean)
    .slice(0, 2)

  if (!phrase && !recent.length) {
    return uniqueLines([
      name ? `This is so helpful, ${name} — thank you for sharing.` : 'This is so helpful — thank you for sharing.',
      'This really resonates. What’s been the biggest lesson so far?',
      'Love the honesty here. Saving this to come back to.',
      'Such a clear takeaway. Grateful you put this out there.',
    ])
  }

  const lines: string[] = []
  if (phrase) {
    lines.push(
      name
        ? `Love this, ${name} — especially ${phrase}.`
        : `Love this — especially ${phrase}.`,
    )
    lines.push(`This hit home around ${phrase}. What sparked it?`)
    lines.push(
      name
        ? `So well said, ${name}. ${phrase} is something more people need to hear.`
        : `So well said. ${phrase} is something more people need to hear.`,
    )
  }
  if (recent[0]) {
    lines.push(`Building on the thread about ${recent[0]} — I’d love to hear more.`)
  }
  if (lines.length < 3) {
    lines.push('Grateful you shared this with the community.')
  }
  return uniqueLines(lines)
}

function baseLocalSuggestions(ctx: CommentSuggestionContext): string[] {
  if ((ctx.parentComment ?? '').trim()) {
    return replyLocalSuggestions(ctx)
  }

  const name = firstName(ctx.authorName)
  const type = (ctx.postType || (ctx.hasMedia ? 'media' : 'text')).toLowerCase()
  const event = ctx.eventTitle?.trim()
  const celebration = ctx.celebrationTitle?.trim()
  const product = ctx.productTitle?.trim()
  const shop = ctx.shopName?.trim()
  const article = ctx.articleTitle?.trim()

  switch (type) {
    case 'celebration':
      return uniqueLines([
        celebration
          ? `Congrats on ${celebration}! This is such wonderful news.`
          : `Congrats${name ? `, ${name}` : ''}! So happy for you.`,
        'Celebrating with you — this is well deserved!',
        'What a moment. Keep shining!',
      ])
    case 'event':
      return uniqueLines([
        event
          ? `This looks great — I’m interested in “${event}”.`
          : 'This sounds valuable. Is there an easy way to RSVP?',
        'Thanks for sharing the details. Looking forward to it!',
        'I’d love to join. Anything we should prep beforehand?',
      ])
    case 'poll':
      return uniqueLines([
        'Just voted — curious what everyone else thinks.',
        'Great question. Can’t wait to see the results.',
        'This made me pause and rethink my answer. Thanks!',
      ])
    case 'product':
      return uniqueLines([
        product
          ? `This ${product} looks lovely — is it available soon?`
          : 'Beautiful find! Where can I learn more?',
        'Love the details. Do you have size or colour options?',
        'Saving this for later — thank you for sharing!',
      ])
    case 'shop':
      return uniqueLines([
        shop
          ? `Love what you’re building with ${shop}. Following along!`
          : 'Your shop looks inspiring — just checked it out.',
        'Amazing curation. Do you ship nationwide?',
        'Rooting for more women-led brands like this.',
      ])
    case 'article':
      return uniqueLines([
        article
          ? `Really thoughtful piece on “${article}”. Thanks for writing this.`
          : 'Insightful read — I appreciated the practical takeaways.',
        'This resonated. Going to share it with my network.',
        'Clear and useful. Do you have a follow-up coming?',
      ])
    case 'repost':
      return uniqueLines([
        'Thanks for amplifying this — an important share.',
        'Glad this is getting more eyes. Completely agree.',
        name ? `Appreciate you resharing this, ${name}.` : 'Appreciate you resharing this.',
      ])
    case 'media':
    case 'image':
    case 'video': {
      const phrase = shortContentPhrase(ctx.content, 5)
      if (phrase) {
        return uniqueLines([
          `These visuals make ${phrase} feel so real — love it!`,
          `Beautiful energy around ${phrase}. What inspired this?`,
          'Stunning capture. More of this, please!',
        ])
      }
      return uniqueLines([
        'These visuals are stunning — thanks for sharing!',
        'Love the energy in this. What inspired it?',
        'Beautiful capture. More of this, please!',
      ])
    }
    case 'post':
    case 'text':
    case 'update':
    default:
      return groundedPostSuggestions(ctx)
  }
}

/** Instant, on-device suggestions — no network required. Refreshes with draftText. */
export function localCommentSuggestions(ctx: CommentSuggestionContext): string[] {
  const draft = normalizeDraft(ctx.draftText)
  const base = baseLocalSuggestions(ctx)

  if (!draft || draft.length < 2) {
    return base.slice(0, 4)
  }

  // Full-length comments: keep related alternatives only (never paste the draft).
  if (draft.length > 120) {
    const related = base.filter((chip) => sharesTokens(chip, draft))
    return filterCommentSuggestionChips([...related, ...base], draft).slice(0, 3)
  }

  const fromDraft = draftRelatedSuggestions(ctx, draft)
  const overlapping = base.filter((chip) => sharesTokens(chip, draft))
  return filterCommentSuggestionChips([...fromDraft, ...overlapping, ...base], draft).slice(0, 4)
}

/** Compact thread lines for AI context (max 5). */
export function formatExistingCommentsForAssist(
  comments?: CommentThreadSnippet[] | null,
): { author_name: string | null; content: string }[] {
  return (comments ?? [])
    .map((row) => ({
      author_name: row.authorName?.trim() || null,
      content: row.content.replace(/\s+/g, ' ').trim().slice(0, 160),
    }))
    .filter((row) => row.content.length >= 8)
    .slice(0, 5)
}
