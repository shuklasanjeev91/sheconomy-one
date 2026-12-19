function stripPairedTag(html: string, tag: string): string {
  const open = new RegExp(`<${tag}\\b[^>]*>`, 'i')
  const close = new RegExp(`</${tag}\\s*>`, 'i')
  let next = html
  for (let i = 0; i < 50; i += 1) {
    const start = next.search(open)
    if (start < 0) break
    const fromOpen = next.slice(start)
    const endRel = fromOpen.search(close)
    if (endRel < 0) {
      next = next.slice(0, start)
      break
    }
    const closeMatch = fromOpen.slice(endRel).match(close)
    const end = start + endRel + (closeMatch?.[0].length ?? 0)
    next = `${next.slice(0, start)}${next.slice(end)}`
  }
  return next
}

/** Strip unsafe tags/attributes while keeping basic formatting tags. */
export function sanitizeListingHtml(html: string): string {
  if (!html?.trim()) return ''

  return stripPairedTag(stripPairedTag(stripPairedTag(html, 'script'), 'style'), 'iframe')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
    .replace(/javascript:/gi, '')
    .trim()
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Turn seller copy into readable marketplace HTML.
 * Plain text / single blocks become short paragraphs; preserves safe rich HTML.
 */
export function formatListingHtml(html: string): string {
  const sanitized = sanitizeListingHtml(html)
  if (!sanitized) return ''

  const hasBlockMarkup = /<(p|div|ul|ol|li|h[1-6]|table|blockquote|br)\b/i.test(sanitized)
  if (hasBlockMarkup) {
    // Ensure consecutive <br> become paragraph breaks for denser CMS paste.
    return sanitized
      .replace(/(?:<br\s*\/?>\s*){2,}/gi, '</p><p>')
      .replace(/<p>\s*<\/p>/gi, '')
  }

  const plain = htmlToPlainText(sanitized)
  if (!plain) return ''

  const chunks = plain
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)

  const paragraphs =
    chunks.length > 1
      ? chunks
      : splitLongPlainParagraph(chunks[0] ?? plain)

  return paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br/>')}</p>`)
    .join('')
}

/** Soft-split a long single-block description into ~2-sentence paragraphs. */
function splitLongPlainParagraph(text: string): string[] {
  const trimmed = text.trim()
  if (trimmed.length < 320) return [trimmed]

  const sentences = trimmed.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g)
  if (!sentences || sentences.length < 2) return [trimmed]

  const paragraphs: string[] = []
  let current = ''
  for (const sentence of sentences) {
    const next = `${current}${sentence}`.trim()
    if (current && next.length > 220) {
      paragraphs.push(current.trim())
      current = sentence.trim()
    } else {
      current = next
    }
  }
  if (current.trim()) paragraphs.push(current.trim())
  return paragraphs.length ? paragraphs : [trimmed]
}

/** Plain-text fallback for native when HTML cannot be rendered. */
export function htmlToPlainText(html: string): string {
  if (!html?.trim()) return ''

  return sanitizeListingHtml(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
