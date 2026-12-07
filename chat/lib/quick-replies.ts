/**
 * Instant chat reply starters — works offline on web, iOS, and Android.
 * Refreshes with the live composer draft so chips stay related while typing.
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
    if (normalizeDraft(out[0]) && key === normalizeDraft(out[0]).toLowerCase()) continue
    seen.add(key)
    out.push(clean)
    if (out.length === max) break
  }
  return out
}

export function localChatQuickReplies(options?: {
  isReply?: boolean
  peerName?: string | null
  /** Live text in the composer — chips complete / relate to it. */
  draftText?: string | null
  latestMessage?: string | null
}): string[] {
  const name = firstName(options?.peerName)
  const draft = normalizeDraft(options?.draftText).slice(0, 120)
  const latest = normalizeDraft(options?.latestMessage).slice(0, 120)

  if (draft.length >= 2) {
    const seedCore = draft.replace(/[.!?…]+$/g, '').trim() || draft
    const hasCloser = /[.!?…]$/.test(draft)
    const isQuestion =
      /\?/.test(draft) || /^(how|what|why|when|where|who|can|do|does|is|are)\b/i.test(draft)
    if (isQuestion) {
      return uniqueLines([
        hasCloser ? draft : `${seedCore}?`,
        name
          ? `${seedCore}${hasCloser ? '' : '?'} Curious what you think, ${name}.`
          : `${seedCore}${hasCloser ? '' : '?'} Curious what you think.`,
        latest
          ? `Re: ${latest.slice(0, 40)} — ${seedCore.toLowerCase()}${hasCloser ? '' : '?'}`
          : `${seedCore}${hasCloser ? '' : '?'} Happy to sync when you’re free.`,
      ])
    }
    return uniqueLines([
      hasCloser ? draft : `${seedCore} — thanks!`,
      name
        ? `${seedCore}${hasCloser ? '' : '.'} Appreciate you, ${name}.`
        : `${seedCore}${hasCloser ? '' : '.'} Appreciate you flagging this.`,
      latest
        ? `${seedCore}${hasCloser ? '' : '.'} Following up on: ${latest.slice(0, 48)}.`
        : `${seedCore}${hasCloser ? '' : '.'} Can we sync briefly later today?`,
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
