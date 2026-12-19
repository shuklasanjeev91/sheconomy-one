/** Escape `%`, `_`, and `\` so user/route text is matched literally in ILIKE. */
export function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

/**
 * Strip PostgREST filter syntax and ILIKE wildcards from a contains-search term.
 * Use before interpolating into `.or(...ilike.%term%)`.
 */
export function sanitizeIlikeContainsTerm(value: string): string {
  return value.replace(/[%_,()\\]/g, ' ').replace(/\s+/g, ' ').trim()
}
