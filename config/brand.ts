/** Official product name — always "SHEconomy" in user-facing copy. */
export const BRAND_NAME = 'SHEconomy' as const

/** Legal operator of the SHEconomy platform. */
export const LEGAL_ENTITY_NAME = 'SHEconomy Pvt Ltd' as const

/** Technical partner of SHEconomy Pvt Ltd — platform engineering and infrastructure. */
export const TECHNICAL_PARTNER_NAME = 'Ampersand Media Maker Pvt Ltd' as const

/** In-app assistant. The marketplace brand stays SHEconomy. */
export const AI_NAME = 'SHERPA' as const

export const BRAND_MEMBER_LABEL = `${BRAND_NAME} member` as const
export const BRAND_SHOP_LABEL = `${BRAND_NAME} shop` as const
export const BRAND_COWORK_LABEL = `${BRAND_NAME} Co-Work` as const

/** Official square logo (1024×1024) — app icon + splash source (CloudFront). */
export const BRAND_LOGO_URL =
  'https://dfasp73o8frrg.cloudfront.net/sheconomy-logo/1024X1024.png' as const

/**
 * Static home LCP hero (public/home-lcp.jpg, ~65KB).
 * Preloaded in document head and used as the first hero slide so Lighthouse
 * discovers an image before marketplace APIs / cover crawls finish.
 */
export const HOME_LCP_IMAGE_URL = '/home-lcp.jpg' as const

/** Public social profiles — footer and marketing surfaces. */
export const BRAND_SOCIAL = {
  instagram: 'https://www.instagram.com/',
  twitter: 'https://twitter.com/',
} as const
