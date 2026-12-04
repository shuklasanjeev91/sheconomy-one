import { useState } from 'react'
import Svg, { Circle, Path } from 'react-native-svg'

import { AppBottomSheet, Text, XStack, YStack } from '~/components/ui'

/** LinkedIn-style identity blue (not brand pink). */
export const VERIFIED_TICK_BLUE = '#0A66C2'

const SIZE_PX = {
  sm: 14,
  md: 18,
  lg: 22,
} as const

export type VerifiedTickSize = keyof typeof SIZE_PX

type VerifiedTickProps = {
  size?: VerifiedTickSize
  /** When set, pressing opens an explanation sheet. */
  kind?: 'identity' | 'shop'
  subjectName?: string | null
  accessibilityLabel?: string
}

export function VerifiedTick({
  size = 'md',
  kind,
  subjectName,
  accessibilityLabel,
}: VerifiedTickProps) {
  const [open, setOpen] = useState(false)
  const px = SIZE_PX[size]
  const label =
    accessibilityLabel ??
    (kind === 'shop' ? 'Verified shop' : 'Verified identity')

  const icon = (
    <Svg width={px} height={px} viewBox="0 0 24 24" accessibilityLabel={label}>
      <Circle cx="12" cy="12" r="12" fill={VERIFIED_TICK_BLUE} />
      <Path
        d="M7.2 12.4l2.6 2.6 7-7"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  )

  if (!kind) {
    return icon
  }

  return (
    <>
      <XStack
        cursor="pointer"
        pressStyle={{ opacity: 0.7 }}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label}
        alignItems="center"
        justifyContent="center"
        flexShrink={0}
      >
        {icon}
      </XStack>
      <AppBottomSheet
        open={open}
        onOpenChange={setOpen}
        title={kind === 'shop' ? 'Verified shop' : 'Verified identity'}
      >
        <YStack gap="$3" paddingBottom="$4">
          <XStack gap="$2" alignItems="center">
            <VerifiedTick size="lg" />
            <Text fontSize={16} fontWeight="700">
              {subjectName?.trim() || (kind === 'shop' ? 'This shop' : 'This member')}
            </Text>
          </XStack>
          <Text fontSize={15} lineHeight={22} color="$color11">
            {kind === 'shop'
              ? 'This shop completed SHEconomy verification. The blue tick means the storefront is trusted for catalog and seller identity.'
              : 'This member has an identity blue tick from SHEconomy. It is separate from human verification used for community access.'}
          </Text>
        </YStack>
      </AppBottomSheet>
    </>
  )
}
