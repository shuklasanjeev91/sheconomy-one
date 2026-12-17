import { config as configBase } from '@tamagui/config/v3'
import { createFont, isWeb } from 'tamagui'

/**
 * Plus Jakarta Sans — modern geometric sans used across marketplace + community UI.
 * Warm enough for SHEconomy, crisp enough for commerce price/meta type.
 *
 * Web loads via `@fontsource/plus-jakarta-sans`.
 * Native loads via `@expo-google-fonts/plus-jakarta-sans` (face map below).
 */
export const APP_FONT_FAMILY_WEB =
  '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif'

const NATIVE_REGULAR = 'PlusJakartaSans_400Regular'
const NATIVE_MEDIUM = 'PlusJakartaSans_500Medium'
const NATIVE_SEMIBOLD = 'PlusJakartaSans_600SemiBold'
const NATIVE_BOLD = 'PlusJakartaSans_700Bold'
const NATIVE_EXTRABOLD = 'PlusJakartaSans_800ExtraBold'

const nativeFace = {
  200: { normal: 'PlusJakartaSans_200ExtraLight' },
  300: { normal: 'PlusJakartaSans_300Light' },
  400: { normal: NATIVE_REGULAR },
  500: { normal: NATIVE_MEDIUM },
  600: { normal: NATIVE_SEMIBOLD },
  700: { normal: NATIVE_BOLD },
  800: { normal: NATIVE_EXTRABOLD },
  900: { normal: NATIVE_EXTRABOLD },
} as const

export function createAppFonts() {
  const bodyBase = configBase.fonts.body
  const headingBase = configBase.fonts.heading

  const body = createFont({
    family: isWeb ? APP_FONT_FAMILY_WEB : NATIVE_REGULAR,
    size: bodyBase.size,
    lineHeight: bodyBase.lineHeight,
    weight: bodyBase.weight,
    letterSpacing: bodyBase.letterSpacing,
    ...(isWeb ? {} : { face: nativeFace }),
  })

  const heading = createFont({
    family: isWeb ? APP_FONT_FAMILY_WEB : NATIVE_BOLD,
    size: headingBase.size,
    lineHeight: headingBase.lineHeight,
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
