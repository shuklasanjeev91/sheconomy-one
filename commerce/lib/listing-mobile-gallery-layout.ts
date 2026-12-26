import { APP_LAYOUT } from '~/lib/layout/constants'

/**
 * Phone PDPs keep a square swipe gallery. iPad / large tablets would otherwise
 * paint a full-width square that fills the landscape viewport and hide the
 * title, price, and buy actions below the fold.
 */
export function listingMobileGalleryHeight(
  windowWidth: number,
  windowHeight: number,
): number | null {
  if (windowWidth < APP_LAYOUT.tabletSideRailMinWidth) return null
  const capped = Math.round(Math.min(windowHeight * 0.48, 520, windowWidth))
  return Math.max(280, capped)
}
