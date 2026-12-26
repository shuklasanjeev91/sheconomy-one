import { useEffect, useRef, type ElementRef } from 'react'
import { Platform, View } from 'react-native'
import type { NativeSyntheticEvent, NativeScrollEvent } from 'react-native'

import { ScrollView, YStack } from '~/components/ui/chrome'
import { setSellerLandingPageScrollController } from '~/components/seller-landing/seller-application-form'
import { scrollHostTransformReset } from '~/lib/layout/styles'
import { useAppBarScroll } from '~/components/navigation/AppBarScrollContext'
import { usePullToRefresh } from '~/hooks/usePullToRefresh'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import { useAppUi } from '~/lib/theme/useAppUi'
import { notifyViewportChanged } from '~/lib/layout/viewport-scroll'

type PageScrollProps = {
  children: React.ReactNode
  /** Pull-down (drag-down) refresh — works on iOS/Android and touch web scroll. */
  onRefresh?: () => void | Promise<void>
  refreshing?: boolean
}

/**
 * Cross-platform scroll container.
 * Web desktop: natural document flow (window scroll) so footer follows content.
 * Native + mobile web: flex ScrollView between sticky header and bottom tabs.
 *
 * Requires a stretch parent on mobile/native. Do not wrap document-scroll routes
 * (desktop commerce/class/co-work) in `flex:1; minHeight:0` — that clips content
 * and kills window scrolling.
 */
export function PageScroll({ children, onRefresh, refreshing }: PageScrollProps) {
  const { isDesktop, isDesktopWeb, mobileTabBarOffset } = useAppLayout()
  const keyboardVisible = useKeyboardVisible()
  const { setScrollY } = useAppBarScroll()
  const ui = useAppUi()
  const { refreshControl, webPullHandlers, runRefresh } = usePullToRefresh({
    onRefresh,
    refreshing,
  })
  const scrollRef = useRef<ElementRef<typeof ScrollView> | null>(null)

  useEffect(() => {
    setSellerLandingPageScrollController({
      scrollToEnd: () => {
        const node = scrollRef.current as {
          scrollToEnd?: (opts?: { animated?: boolean }) => void
        } | null
        node?.scrollToEnd?.({ animated: false })
      },
      scrollToOffset: (y: number) => {
        const node = scrollRef.current as {
          scrollTo?: (opts: { y: number; animated?: boolean }) => void
        } | null
        node?.scrollTo?.({ y, animated: false })
      },
    })
    return () => setSellerLandingPageScrollController(null)
  }, [])

  useEffect(() => {
    return () => setScrollY(0)
  }, [setScrollY])

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setScrollY(event.nativeEvent.contentOffset.y)
    notifyViewportChanged()
  }

  const useDocumentScroll = Platform.OS === 'web' && isDesktopWeb

  if (useDocumentScroll) {
    return (
      <YStack
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        flexGrow={1}
        flexShrink={0}
        backgroundColor={ui.background}
        style={{ flex: '1 0 auto' }}
      >
        {onRefresh ? (
          <YStack
            alignItems="center"
            paddingVertical="$2"
            cursor="pointer"
            onPress={() => void runRefresh()}
            hoverStyle={{ opacity: 0.85 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
          >
            {/* Subtle desktop affordance — drag-down is for touch/native. */}
          </YStack>
        ) : null}
        {children}
      </YStack>
    )
  }

  // Reserve space only when the mobile tab dock is actually shown (not desktop and not while keyboard is open).
  const bottomInset = isDesktop || keyboardVisible ? 0 : mobileTabBarOffset

  const scroller = (
    <ScrollView
      ref={scrollRef}
      flex={1}
      width="100%"
      maxWidth="100%"
      backgroundColor={ui.background}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      refreshControl={refreshControl}
      {...(webPullHandlers as object)}
      style={
        Platform.OS === 'web'
          ? ({
              flex: 1,
              minHeight: 0,
              height: '100%',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              marginBottom: bottomInset,
              ...scrollHostTransformReset(),
            } as const)
          : ({ flex: 1, minHeight: 0 } as const)
      }
      contentContainerStyle={{
        width: '100%',
        maxWidth: '100%',
        flexGrow: 1,
        backgroundColor: ui.background,
        paddingBottom: 0,
      }}
    >
      {children}
    </ScrollView>
  )

  if (Platform.OS === 'web') return scroller

  return (
    <View style={{ flex: 1, minHeight: 0, width: '100%' }}>
      {scroller}
    </View>
  )
}
