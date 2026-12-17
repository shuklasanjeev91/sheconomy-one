/**
 * Map thrown/network errors into copy safe for customers.
 * Technical detail (blob UUIDs, Postgres codes, stack noise) is __DEV__-only.
 */

import { Alert, Platform } from 'react-native'

const DEFAULT_FALLBACK = 'Something went wrong. Please try again shortly.'

/** True only in local/dev clients — store / OTA / production builds are false. */
export function isDeveloperErrorVisible(): boolean {
  return process.env.EXPO_PUBLIC_APP_ENV === 'development' && typeof __DEV__ !== 'undefined' && __DEV__
}

/**
 * Inline / banner error string for UI.
 * Production: `null` (callers should keep Retry buttons, omit the text).
 * Development: trimmed raw string when present.
 */
export function developerErrorText(error: unknown): string | null {
  if (!isDeveloperErrorVisible()) return null
  const raw = extractRawMessage(error)
  return raw || null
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
  const friendly = fallback.trim() || DEFAULT_FALLBACK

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
