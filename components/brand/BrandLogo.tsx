import { useState } from 'react'

import { Image } from '~/components/ui/chrome'
import { getBrandLogoSource, getLocalBrandLogoSrc } from '~/lib/brand/logo-assets'
import type { SheconomyLogoVariant } from '~/lib/supabase/brand'

import { BRAND_NAME } from '~/config/brand'

type BrandLogoProps = {
  variant?: SheconomyLogoVariant
  compact?: boolean
  width?: number
  height?: number
  accessibilityLabel?: string
}

/** Web/SSR brand mark — local transparent PNG first, remote PNG as fallback. */
export function BrandLogo({
  variant,
  compact = false,
  width,
  height,
  accessibilityLabel,
}: BrandLogoProps) {
  const resolved: SheconomyLogoVariant = variant ?? (compact ? 'icon' : 'primary')
  const localSrc = getLocalBrandLogoSrc(resolved)
  const { src: remoteSrc, fallbackSrc } = getBrandLogoSource(resolved)
  const [uri, setUri] = useState(localSrc)
  const w =
    width ??
    (resolved === 'icon' ? (compact ? 36 : 40) : compact ? 120 : 160)
  const h =
    height ??
    (resolved === 'icon' ? (compact ? 36 : 40) : compact ? 32 : 44)
  const label = accessibilityLabel ?? `${BRAND_NAME} logo`

  return (
    <Image
      key={uri}
      src={uri}
      width={w}
      height={h}
      objectFit="contain"
      loading="eager"
      fetchPriority="low"
      alt={label}
      accessibilityLabel={label}
      style={{ backgroundColor: 'transparent' }}
      onError={() => {
        if (uri === localSrc) setUri(remoteSrc)
        else if (uri !== fallbackSrc) setUri(fallbackSrc)
      }}
    />
  )
}
