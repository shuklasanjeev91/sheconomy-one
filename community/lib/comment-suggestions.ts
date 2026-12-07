/**
 * LinkedIn-style comment starters for posts and replies.
 * Instant UI chips; AI refines via `comment_suggestions`.
 * Reply mode addresses the comment as a peer — never as the post author.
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
}

/** Bump when prompt/local copy changes so in-memory AI chip caches invalidate. */
export const COMMENT_SUGGESTION_ASSIST_VERSION = 3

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
  })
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
  if (phrase.length > 70) return `${phrase.slice(0, 69).trim()}…`
  return phrase
}

function replyLocalSuggestions(ctx: CommentSuggestionContext): string[] {
  const name = firstName(ctx.authorName)
  const snippet = (ctx.parentComment ?? '').replace(/\s+/g, ' ').trim()
  const short = snippet.length > 72 ? `${snippet.slice(0, 69).trim()}…` : snippet
  const focus = shortContentPhrase(snippet, 6)

  return [
    name
      ? `That’s a great point, ${name} — thanks for adding this.`
      : 'That’s a great point — thanks for adding this.',
    short
      ? `I agree with you on “${short}”. How did you approach that?`
      : 'I agree with you here. How did you approach that?',
    name
      ? `Thanks for clarifying, ${name}. That helps a lot.`
      : 'Thanks for clarifying — that helps a lot.',
    focus
      ? `Interesting take on ${focus}. Would love to hear a bit more.`
      : 'Interesting take. Would love to hear a bit more about your experience.',
  ]
}

function groundedPostSuggestions(ctx: CommentSuggestionContext): string[] {
  const name = firstName(ctx.authorName)
  const phrase = shortContentPhrase(ctx.content, 7)
  const recent = (ctx.existingComments ?? [])
    .map((row) => shortContentPhrase(row.content, 5))
    .filter(Boolean)
    .slice(0, 2)

  if (!phrase && !recent.length) {
    return [
      name
        ? `Thanks for sharing this, ${name} — really insightful.`
        : 'Thanks for sharing this — really insightful.',
      'This resonates. What’s the next step you’re focusing on?',
      'Great perspective. Bookmarking this to revisit later.',
      'Appreciate you putting this out there for the community.',
    ]
  }

  const lines: string[] = []
  if (phrase) {
    lines.push(
      name
        ? `Thanks for sharing this, ${name} — “${phrase}” really lands.`
        : `“${phrase}” really lands — thanks for putting this into words.`,
    )
    lines.push(`This resonates, especially around ${phrase}. What’s next?`)
    lines.push(`Love how clearly you framed ${phrase}. Bookmarking this.`)
  }
  if (recent[0]) {
    lines.push(`Building on the thread about ${recent[0]} — curious to hear more.`)
  }
  if (lines.length < 3) {
    lines.push('Appreciate you putting this out there for the community.')
  }
  return lines.slice(0, 4)
}

/** Instant, on-device suggestions — no network required. */
export function localCommentSuggestions(ctx: CommentSuggestionContext): string[] {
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
      return [
        celebration
          ? `Congratulations on ${celebration}! So well deserved.`
          : `Congratulations${name ? `, ${name}` : ''}! Wishing you all the best.`,
        'This is wonderful news — celebrating with you!',
        'So happy for you. Keep shining!',
      ]
    case 'event':
      return [
        event
          ? `This looks great — I’ve marked my interest for “${event}”.`
          : 'This sounds valuable. Is there a way to RSVP or get a reminder?',
        'Thanks for sharing the details. Looking forward to this!',
        'I’d love to join. Any prep we should do beforehand?',
      ]
    case 'poll':
      return [
        'Interesting options — just voted. Curious what others think.',
        'Great question. The results will be insightful.',
        'Thanks for posting this — it helped me clarify my own view.',
      ]
    case 'product':
      return [
        product
          ? `This ${product} looks lovely — is it available to ship soon?`
          : 'Beautiful find! Where can I learn more or buy this?',
        'Love the details. Do you have size or colour options?',
        'Bookmarking this — thanks for sharing!',
      ]
    case 'shop':
      return [
        shop
          ? `Love what you’re building with ${shop}. Following along!`
          : 'Your shop looks inspiring — just checked it out.',
        'Amazing curation. Do you ship nationwide?',
        'Rooting for more women-led brands like this.',
      ]
    case 'article':
      return [
        article
          ? `Really thoughtful piece on “${article}”. Thanks for writing this.`
          : 'Insightful read — I appreciated the practical takeaways.',
        'This resonated. Going to share it with my network.',
        'Clear and useful. Do you have a follow-up on next steps?',
      ]
    case 'repost':
      return [
        'Thanks for amplifying this — an important share.',
        'Glad this is getting more eyes. I agree with the message.',
        name ? `Appreciate you resharing this, ${name}.` : 'Appreciate you resharing this.',
      ]
    case 'media':
    case 'image':
    case 'video': {
      const phrase = shortContentPhrase(ctx.content, 6)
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
    case 'post':
    case 'text':
    case 'update':
    default:
      return groundedPostSuggestions(ctx)
  }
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
