import { APP_LAYOUT } from '~/lib/layout/constants'

/**
 * Phone class players stay 16:9. iPad / large tablets would otherwise paint a
 * full-width 16:9 frame that fills the landscape viewport and hide the title,
 * stats, and enroll actions below the fold.
 */
export function classProgramPlayerMaxHeight(
  windowWidth: number,
  windowHeight: number,
): number | null {
  if (windowWidth < APP_LAYOUT.tabletSideRailMinWidth) return null
  const sixteenNine = Math.round((windowWidth * 9) / 16)
  const capped = Math.round(Math.min(windowHeight * 0.46, 480, sixteenNine))
  return Math.max(240, capped)
}
