/** Decode a URI component without throwing on malformed `%` sequences. */
export function safeDecodeURIComponent(value: string | null | undefined, fallback = ''): string {
  if (value == null) return fallback
  const raw = String(value)
  if (!raw) return fallback
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}
