import { useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'

import { Text, YStack } from '~/components/ui'
import { useAppUi } from '~/lib/theme/useAppUi'

const DEFAULT_COLLAPSED_HEIGHT = 168

type SeeMoreCollapseProps = {
  children: ReactNode
  /** Collapsed max height before See more (default 140). */
  collapsedHeight?: number
  /** Force show See more even for short content (default false — always allow expand UI when content can overflow). */
  alwaysShowToggle?: boolean
}

/**
 * Marketplace-style See more / See less for PDP accordion bodies and description.
 * Always shows the toggle so every accordion section can expand like Myntra.
 */
export function SeeMoreCollapse({
  children,
  collapsedHeight = DEFAULT_COLLAPSED_HEIGHT,
  alwaysShowToggle = true,
}: SeeMoreCollapseProps) {
  const ui = useAppUi()
  const [expanded, setExpanded] = useState(false)
  const showToggle = alwaysShowToggle

  return (
    <YStack gap="$2" width="100%" maxWidth="100%" alignSelf="stretch">
      <YStack width="100%" maxWidth="100%" position="relative">
        <YStack
          width="100%"
          maxWidth="100%"
          alignSelf="stretch"
          maxHeight={!expanded ? collapsedHeight : undefined}
          overflow={!expanded ? 'hidden' : undefined}
        >
          {children}
        </YStack>
        {!expanded && showToggle ? (
          <LinearGradient
            colors={['transparent', ui.surface]}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 48,
              ...(Platform.OS === 'web' ? ({ pointerEvents: 'none' } as const) : null),
            }}
            pointerEvents="none"
          />
        ) : null}
      </YStack>
      {showToggle ? (
        <Text
          fontSize={14}
          fontWeight="700"
          color={ui.brand}
          cursor="pointer"
          onPress={() => setExpanded((current) => !current)}
          accessibilityRole="button"
          alignSelf="flex-start"
        >
          {expanded ? 'See less' : 'See more'}
        </Text>
      ) : null}
    </YStack>
  )
}
