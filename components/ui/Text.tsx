import { forwardRef, type ComponentType } from 'react'
import { Text as RNText } from 'react-native'
import {
  H1 as TH1,
  H2 as TH2,
  H3 as TH3,
  H4 as TH4,
  H5 as TH5,
  H6 as TH6,
  Paragraph as TParagraph,
  SizableText as TSizableText,
  Text as TText,
  styled,
  type GetProps,
} from 'tamagui'

import { READABLE_BODY, READABLE_SECONDARY } from '~/config/readable-type'

/** Cap OS accessibility font scaling so layout stays usable on Large/Largest settings. */
export const MAX_FONT_SIZE_MULTIPLIER = 1.3

// Catch RN Text / Tamagui internals that bypass our wrappers (no-op in unit mocks).
try {
  if (RNText) {
    const rnDefaults =
      (RNText as { defaultProps?: { maxFontSizeMultiplier?: number } }).defaultProps ?? {}
    ;(RNText as { defaultProps?: Record<string, unknown> }).defaultProps = {
      ...rnDefaults,
      maxFontSizeMultiplier: rnDefaults.maxFontSizeMultiplier ?? MAX_FONT_SIZE_MULTIPLIER,
    }
  }
} catch {
  // ignore — vitest react-native stub may not expose Text
}

type WithFontCap = { maxFontSizeMultiplier?: number }

function withFontCap<P extends WithFontCap>(Component: ComponentType<P>, displayName: string) {
  const Wrapped = forwardRef<unknown, P>(function FontCapped(props, ref) {
    const { maxFontSizeMultiplier = MAX_FONT_SIZE_MULTIPLIER, ...rest } = props
    return <Component ref={ref as never} maxFontSizeMultiplier={maxFontSizeMultiplier} {...(rest as P)} />
  })
  Wrapped.displayName = displayName
  return Wrapped
}

/** App Text — Figtree tracking by default (readable across every screen). */
const AppText = styled(TText, {
  name: 'AppText',
  letterSpacing: -0.12,
})

const AppParagraph = styled(TParagraph, {
  name: 'AppParagraph',
  fontSize: READABLE_BODY.fontSize,
  lineHeight: READABLE_BODY.lineHeight,
  letterSpacing: READABLE_BODY.letterSpacing,
  fontWeight: READABLE_BODY.fontWeight,
  textAlign: READABLE_BODY.textAlign,
  width: '100%',
  maxWidth: '100%',
  alignSelf: 'stretch',
})

const AppSizableText = styled(TSizableText, {
  name: 'AppSizableText',
  letterSpacing: READABLE_SECONDARY.letterSpacing,
})

export const Text = withFontCap(AppText as ComponentType<GetProps<typeof AppText>>, 'Text')
export const Paragraph = withFontCap(
  AppParagraph as ComponentType<GetProps<typeof AppParagraph>>,
  'Paragraph',
)
export const SizableText = withFontCap(
  AppSizableText as ComponentType<GetProps<typeof AppSizableText>>,
  'SizableText',
)
export const H1 = withFontCap(TH1 as ComponentType<GetProps<typeof TH1>>, 'H1')
export const H2 = withFontCap(TH2 as ComponentType<GetProps<typeof TH2>>, 'H2')
export const H3 = withFontCap(TH3 as ComponentType<GetProps<typeof TH3>>, 'H3')
export const H4 = withFontCap(TH4 as ComponentType<GetProps<typeof TH4>>, 'H4')
export const H5 = withFontCap(TH5 as ComponentType<GetProps<typeof TH5>>, 'H5')
export const H6 = withFontCap(TH6 as ComponentType<GetProps<typeof TH6>>, 'H6')
