/**
 * Instant chat reply starters — works offline on web, iOS, and Android.
 * While typing, show related complete alternatives (never concatenate the draft).
 */

function normalizeDraft(text?: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

function firstName(name?: string | null): string | null {
  const trimmed = name?.trim()
  if (!trimmed) return null
  return trimmed.split(/\s+/)[0] ?? trimmed
}

function uniqueLines(rows: string[], max = 4): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const row of rows) {
    const clean = row.replace(/\s+/g, ' ').trim()
    if (!clean || clean.length > 140) continue
    const key = clean.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(clean)
    if (out.length === max) break
  }
  return out
}

function meaningfulTokens(text: string): string[] {
  const stop = new Set([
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
    'sure',
    'would',
    'could',
    'should',
    'here',
    'there',
    'more',
    'also',
  ])
  return (
    text
      .toLowerCase()
      .match(/[a-z0-9']{3,}/g)
      ?.filter((token) => !stop.has(token)) ?? []
  )
}

export function localChatQuickReplies(options?: {
  isReply?: boolean
  peerName?: string | null
  /** Live text in the composer — chips stay related without concatenating it. */
  draftText?: string | null
  latestMessage?: string | null
}): string[] {
  const name = firstName(options?.peerName)
  const draft = normalizeDraft(options?.draftText).slice(0, 120)
  const latest = normalizeDraft(options?.latestMessage).slice(0, 80)

  if (draft.length >= 2) {
    const topic = meaningfulTokens(draft).slice(0, 3).join(' ')
    const lower = draft.toLowerCase()
    if (/\b(congrat|congrats|happy birthday|good luck|well done)\b/.test(lower)) {
      return uniqueLines([
        'Congratulations — so happy for you!',
        name ? `That’s wonderful news, ${name}. Celebrating with you!` : 'That’s wonderful news. Celebrating with you!',
        'Wishing you every success ahead!',
      ])
    }
    if (/\?/.test(draft) || /^(how|what|why|when|where|who|can|do|does|is|are)\b/i.test(draft)) {
      return uniqueLines([
        topic ? `Curious about ${topic} — what’s your take?` : 'Curious to hear your take on this.',
        name ? `${name}, happy to sync when you’re free.` : 'Happy to sync when you’re free.',
        latest ? `Re your note — can we unpack that briefly?` : 'Can we unpack that briefly?',
      ])
    }
    return uniqueLines([
      topic
        ? `Sounds good on ${topic} — thanks for the update.`
        : 'Sounds good — thanks for the update.',
      name ? `Appreciate you flagging this, ${name}.` : 'Appreciate you flagging this.',
      latest
        ? 'Got it — happy to help with next steps.'
        : 'Can we sync briefly later today?',
    ])
  }

  if (options?.isReply) {
    return uniqueLines([
      'Got it — thanks for the update!',
      'Makes sense. Happy to help with next steps.',
      name ? `Appreciate you flagging this, ${name}.` : 'Appreciate you flagging this.',
      'Can we sync briefly later today?',
    ])
  }
  return uniqueLines([
    name ? `Hi ${name} — hope you’re doing well!` : 'Hi! Hope you’re doing well.',
    'Quick question when you have a moment.',
    'Would love to connect and exchange notes.',
    'Thanks for connecting — looking forward to chatting.',
  ])
}
