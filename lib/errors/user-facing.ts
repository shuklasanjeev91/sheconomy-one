/**
 * Map thrown/network errors into copy safe for customers.
 * Technical detail (blob UUIDs, Postgres codes, stack noise) is __DEV__-only.
 */

const TECHNICAL_PATTERNS: RegExp[] = [
  /unable to resolve data for blob/i,
  /specified blob is invalid/i,
  /network request failed/i,
  /failed to fetch/i,
  /fetch failed/i,
  /timeout/i,
  /ECONN|ENOTFOUND|ETIMEDOUT/i,
  /JWT|PGRST|postgres|supabase/i,
  /^Error:\s*/i,
]

const DEFAULT_FALLBACK = 'Something went wrong. Please try again shortly.'

function extractRawMessage(error: unknown): string {
  if (error == null) return ''
  if (typeof error === 'string') return error.trim()
  if (error instanceof Error) return error.message?.trim() || error.name || ''
  if (typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string') return message.trim()
  }
  try {
    return String(error).trim()
  } catch {
    return ''
  }
}

function looksTechnical(message: string): boolean {
  if (!message) return true
  if (TECHNICAL_PATTERNS.some((pattern) => pattern.test(message))) return true
  // UUID / blob-style identifiers
  if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(message)) {
    return true
  }
  return false
}

/** True when the failure is the RN FileReader / blob GC race (or similar transport noise). */
export function isTransientBlobTransportError(error: unknown): boolean {
  const raw = extractRawMessage(error)
  return /unable to resolve data for blob|specified blob is invalid/i.test(raw)
}

/**
 * Customer-safe error string.
 * - Production: always friendly (never raw transport / blob / SQL text)
 * - Development: friendly first line + raw detail underneath
 */
export function toUserFacingError(
  error: unknown,
  fallback: string = DEFAULT_FALLBACK,
): string {
  const raw = extractRawMessage(error)
  const friendly =
    raw && !looksTechnical(raw) ? raw : fallback.trim() || DEFAULT_FALLBACK

  if (typeof __DEV__ !== 'undefined' && __DEV__ && raw && raw !== friendly) {
    return `${friendly}\n\n${raw}`
  }

  return friendly
}
