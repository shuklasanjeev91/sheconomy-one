/**
 * Map thrown/network errors into copy safe for customers.
 * Technical detail (blob UUIDs, Postgres codes, stack noise) is __DEV__-only.
 */

import { Alert, Platform } from 'react-native'

const TECHNICAL_PATTERNS: RegExp[] = [
  /unable to resolve data for blob/i,
  /specified blob is invalid/i,
  /network request failed/i,
  /failed to fetch/i,
  /fetch failed/i,
  /timeout/i,
  /ECONN|ENOTFOUND|ETIMEDOUT/i,
  /JWT|PGRST|postgres|supabase/i,
  /invalid input syntax/i,
  /violates|constraint|relation ["']|duplicate key|schema cache|sqlstate|pl\/pgsql|new row for/i,
  /^Error:\s*/i,
]

const DEFAULT_FALLBACK = 'Something went wrong. Please try again shortly.'

/** True only in local/dev clients — store / OTA / production builds are false. */
export function isDeveloperErrorVisible(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__
}

/**
 * Inline / banner error string for UI.
 * Production: friendly fallback so screens never go blank.
 * Development: trimmed raw string when present.
 */
export function developerErrorText(error: unknown): string | null {
  const raw = extractRawMessage(error)
  if (!raw) return null
  if (!isDeveloperErrorVisible()) return DEFAULT_FALLBACK
  return raw
}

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

  if (isDeveloperErrorVisible() && raw && raw !== friendly) {
    return `${friendly}\n\n${raw}`
  }

  return friendly
}

/**
 * Native Alert that never shows raw transport/SQL text outside `__DEV__`.
 * On web, no-ops when not developer-visible (callers should prefer toast/UI).
 */
export function alertUserFacingError(
  title: string,
  error: unknown,
  fallback: string = DEFAULT_FALLBACK,
): void {
  if (!isDeveloperErrorVisible()) {
    // Production: silent — no alert with error detail.
    return
  }
  const message = toUserFacingError(error, fallback)
  if (Platform.OS === 'web') {
    // Keep parity with native for local web debugging.
    // eslint-disable-next-line no-alert
    window.alert(`${title}\n\n${message}`)
    return
  }
  Alert.alert(title, message)
}
