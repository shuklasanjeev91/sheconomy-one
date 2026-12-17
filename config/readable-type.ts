/**
 * App-wide readable type tokens — marketplace / community / chat / settings.
 * Figtree reads best with slightly open leading and mild negative tracking.
 */

/** Default body copy (descriptions, posts, help, legal) — full width, justified. */
export const READABLE_BODY = {
  fontSize: 15,
  lineHeight: 24,
  letterSpacing: -0.15,
  fontWeight: '400' as const,
  textAlign: 'justify' as const,
  width: '100%' as const,
} as const

/** Secondary / supporting copy. */
export const READABLE_SECONDARY = {
  fontSize: 14,
  lineHeight: 22,
  letterSpacing: -0.12,
  fontWeight: '400' as const,
  textAlign: 'justify' as const,
  width: '100%' as const,
} as const

/** Compact meta / captions — still readable. */
export const READABLE_CAPTION = {
  fontSize: 13,
  lineHeight: 20,
  letterSpacing: -0.1,
  fontWeight: '400' as const,
  textAlign: 'justify' as const,
} as const

/** Build Tamagui body lineHeight map (~1.55–1.65× size). */
export function buildReadableBodyLineHeights(
  size: Record<string | number, number>,
): Record<string | number, number> {
  const next: Record<string | number, number> = {}
  for (const [key, value] of Object.entries(size)) {
    const px = Number(value)
    if (!Number.isFinite(px)) continue
    // Small UI type: slightly open; display sizes: keep tighter.
    const ratio = px <= 14 ? 1.6 : px <= 20 ? 1.55 : px <= 32 ? 1.4 : 1.3
    next[key] = Math.round(px * ratio)
  }
  return next
}

/** Mild negative tracking for Figtree across Tamagui size steps. */
export function buildReadableLetterSpacing(
  size: Record<string | number, number>,
): Record<string | number, number> {
  const next: Record<string | number, number> = {}
  for (const [key, value] of Object.entries(size)) {
    const px = Number(value)
    if (!Number.isFinite(px)) continue
    next[key] = px <= 16 ? -0.15 : px <= 24 ? -0.2 : -0.35
  }
  return next
}
