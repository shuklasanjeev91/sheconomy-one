import {
  getSheconomyLogoUrl,
  getSheconomyLogoUrlLegacy,
  type SheconomyLogoVariant,
} from '~/lib/supabase/brand'

/** Local transparent marks served from `/brand` on web. */
export function getLocalBrandLogoSrc(variant: SheconomyLogoVariant = 'primary'): string {
  return variant === 'icon' ? '/brand/logo-icon.png' : '/brand/logo-wordmark.png'
}

/**
 * Brand mark URLs from the public `sheconomy-logo` Supabase bucket.
 * These objects are transparent PNGs; callers should not send them through
 * the image optimizer, which can flatten alpha on larger renders.
 */
export function getBrandLogoSource(variant: SheconomyLogoVariant = 'primary'): {
  src: string
  fallbackSrc: string
} {
  return {
    src: getSheconomyLogoUrl(variant),
    fallbackSrc: getSheconomyLogoUrlLegacy(variant),
  }
}
