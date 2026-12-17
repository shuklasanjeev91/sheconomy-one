import { config as configBase } from '@tamagui/config/v3'
import { createFont, isWeb } from 'tamagui'

import {
  buildReadableBodyLineHeights,
  buildReadableLetterSpacing,
} from '~/config/readable-type'

/**
 * Figtree — live Myntra storefront family.
 * Body leading/tracking tuned for readable marketplace + community copy app-wide.
 *
 * Web: `@fontsource/figtree`
 * Native: `@expo-google-fonts/figtree`
 */
export const APP_FONT_FAMILY_WEB =
  'Figtree, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'

const NATIVE_REGULAR = 'Figtree_400Regular'
const NATIVE_MEDIUM = 'Figtree_500Medium'
const NATIVE_SEMIBOLD = 'Figtree_600SemiBold'
const NATIVE_BOLD = 'Figtree_700Bold'
const NATIVE_EXTRABOLD = 'Figtree_800ExtraBold'
const NATIVE_BLACK = 'Figtree_900Black'

const nativeFace = {
  300: { normal: 'Figtree_300Light' },
  400: { normal: NATIVE_REGULAR },
  500: { normal: NATIVE_MEDIUM },
  600: { normal: NATIVE_SEMIBOLD },
  700: { normal: NATIVE_BOLD },
  800: { normal: NATIVE_EXTRABOLD },
  900: { normal: NATIVE_BLACK },
} as const

export function createAppFonts() {
  const bodyBase = configBase.fonts.body
  const headingBase = configBase.fonts.heading
  const bodyLineHeight = buildReadableBodyLineHeights(bodyBase.size as Record<string | number, number>)
  const bodyLetterSpacing = buildReadableLetterSpacing(bodyBase.size as Record<string | number, number>)

  const body = createFont({
    family: isWeb ? APP_FONT_FAMILY_WEB : NATIVE_REGULAR,
    size: bodyBase.size,
    lineHeight: bodyLineHeight,
    weight: bodyBase.weight,
    letterSpacing: bodyLetterSpacing,
    ...(isWeb ? {} : { face: nativeFace }),
  })

  const heading = createFont({
    family: isWeb ? APP_FONT_FAMILY_WEB : NATIVE_BOLD,
    size: headingBase.size,
    lineHeight: buildReadableBodyLineHeights(headingBase.size as Record<string | number, number>),
    weight: headingBase.weight,
    letterSpacing: headingBase.letterSpacing,
    transform: headingBase.transform,
    ...(isWeb ? {} : { face: nativeFace }),
  })

  return {
    ...configBase.fonts,
    body,
    heading,
  }
}
