import { usePathname } from 'one'
import { useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'

import { AuthButton } from '~/components/auth/AuthAccountButton'
import { XStack, YStack } from '~/components/ui/chrome'
import { tabBarPositionStyle } from '~/lib/layout/styles'
import { buildSignInUrl } from '~/lib/auth/redirect'
import { openHumanVerification } from '~/lib/gender-verification/open-request'
import { navigateApp } from '~/lib/platform/navigate'
import { isCreateShopPath } from '~/lib/routes'
import { mobileTabBarDockStyle } from '~/lib/theme/surfaces'
import { useAccess } from '~/hooks/useAccess'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useKeyboardVisible } from '~/hooks/useKeyboardVisible'
import { useStableMedia } from '~/hooks/useStableMedia'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { useVendorShops } from '~/hooks/useVendorShops'
import { useCoWorkTheme } from '~/co-work/lib/theme'

import {
  getAppColors,
  buildMobileBottomTabs,
  getMobileBottomTabMiddleTabs,
  getMobileBottomTabSection,
  type AppMobileTabItem,
} from '~/components/navigation/app/config'
import {
  getBottomTabWidthTier,
  shouldShowBottomTabLabels,
} from '~/components/navigation/app/mobile-tab-bar-width'
import { MobileTabBarItem } from '~/components/navigation/app/MobileTabBarItem'
import { warmProductTabRoute } from '~/components/navigation/app/warm-product-tab-route'
import {
  collapseLiveMeetingForBrowsing,
  shouldCollapseMeetingBeforeNavigate,
} from '~/co-work/lib/meeting-browse'
import { useAppUi, useIsDarkTheme } from '~/lib/theme/useAppUi'
import { QA } from '~/lib/qa/test-ids'

const TAB_ICON = { active: 24, inactive: 22 } as const

/** Native-style full-width bottom tab bar — frosted dock, pill active states. */
export function AppMobileBottomTabs() {
  const pathname = usePathname()
  const { tier, isFemale, isAuthenticated, isTierKnown } = useAccess()
  const { safeBottom } = useAppLayout()
  const { shops, primaryShopId, isLoading: shopsLoading } = useVendorShops()
  const hasShops = shops.length > 0
  // Optimistic highlight so tab presses feel instant while the route settles.
  const [pendingPath, setPendingPath] = useState<string | null>(null)

  useEffect(() => {
    setPendingPath(null)
  }, [pathname])

  const activePath = pendingPath ?? pathname

  const ui = useAppUi()
  const isDarkTheme = useIsDarkTheme()
  const { ui: coworkUi } = useCoWorkTheme()
  const appColors = getAppColors(ui)
  const { width } = useStableWindowDimensions()
  const media = useStableMedia()
  const widthTier = getBottomTabWidthTier(width, media.gtSm)
  const showLabels = shouldShowBottomTabLabels(widthTier)

  const tabs = useMemo((): AppMobileTabItem[] => {
    const section = getMobileBottomTabSection(pathname)
    if (!section) {
      return []
    }

    return buildMobileBottomTabs(
      section,
      getMobileBottomTabMiddleTabs(
        section,
        section === 'commerce'
          ? { hasShops, primaryShopId, shopsPending: shopsLoading }
          : undefined,
        widthTier,
      ),
      tier,
      widthTier,
      isTierKnown,
    )
  }, [hasShops, isAuthenticated, isTierKnown, pathname, primaryShopId, shopsLoading, tier, widthTier])

  const section = getMobileBottomTabSection(pathname)
  const keyboardVisible = useKeyboardVisible()

  if (tabs.length === 0 || keyboardVisible) {
    return null
  }

  const tabTestSection = section ?? 'app'

  const isCoWork = section === 'co-work'
  // Brand pink on its own light tint is below 4.5:1 for the small tab labels.
  const activeColor = isCoWork ? coworkUi.brandLight : isDarkTheme ? appColors.brand : ui.brandDark
  const inactiveColor = isCoWork ? coworkUi.textMuted : appColors.icon
  const dockSurface = isCoWork ? coworkUi.controlsDock : ui.chromeBg
  const activePillBg = isCoWork ? coworkUi.brandMuted : `${appColors.brand}14`

  function focusPathForTab(tab: AppMobileTabItem) {
    return String(tab.href)
  }

  function isTabFocused(tab: AppMobileTabItem) {
    return tab.match ? tab.match(activePath) : activePath === tab.href
  }

  function pressTab(tab: AppMobileTabItem) {
    const href = focusPathForTab(tab)

    // Create shop opens the public seller landing. Keep the old gated path
    // handling only if a leftover Create shop href still points at it.
    if (isCreateShopPath(href) && !hasShops && isTierKnown) {
      if (isFemale) {
        // fall through to navigate
      } else if (isAuthenticated) {
        openHumanVerification({ returnTo: href })
        return
      } else {
        navigateApp(buildSignInUrl(href))
        return
      }
    }

    if (tab.match ? tab.match(pathname) : pathname === tab.href) {
      setPendingPath(null)
      return
    }
    warmProductTabRoute(href)
    setPendingPath(href)
    if (shouldCollapseMeetingBeforeNavigate()) {
      collapseLiveMeetingForBrowsing({ href })
      return
    }
    navigateApp(tab.href)
  }

  return (
    <YStack
      {...(Platform.OS === 'web' ? ({ 'data-app-mobile-tabs': 'true' } as Record<string, string>) : null)}
      zIndex={95_000}
      // Keep tabs visible on all native phones/tablets — `$gtMd` can mis-fire
      // with Tamagui media on RN and hide the dock entirely.
      {...(Platform.OS === 'web' ? { $gtMd: { display: 'none' as const } } : { display: 'flex' })}
      width="100%"
      maxWidth="100%"
      alignSelf="stretch"
      pointerEvents="box-none"
      position={Platform.OS === 'web' ? undefined : 'relative'}
      style={
        Platform.OS === 'web'
          ? tabBarPositionStyle()
          : { position: 'relative', width: '100%' }
      }
    >
      <XStack
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        alignItems="stretch"
        paddingTop={4}
        // Home-indicator only — avoid stacking extra bottom padding on top of safe area.
        paddingBottom={safeBottom > 0 ? safeBottom : Platform.OS === 'ios' ? 4 : 2}
        pointerEvents="auto"
        role="tablist"
        aria-label="Primary"
        style={mobileTabBarDockStyle(ui, {
          dark: isCoWork,
          surface: dockSurface,
        })}
      >
        {tabs.map((tab) => {
          const isAuthTab = tab.label === 'You'
          const isFocused = isTabFocused(tab)

          if (isAuthTab) {
            return (
              <YStack
                key={`${tab.label}-${String(tab.href)}`}
                flex={1}
                minWidth={0}
                alignSelf="stretch"
              >
                <AuthButton
                  variant="tab"
                  isFocused={isFocused}
                  activeColor={activeColor}
                  inactiveColor={inactiveColor}
                  activePillBg={activePillBg}
                  surfaceColor={dockSurface}
                  tabLabel={tab.label}
                  showTabLabel={showLabels}
                />
              </YStack>
            )
          }

          const Icon = tab.icon
          const iconNode = (
            <Icon
              size={isFocused ? TAB_ICON.active : TAB_ICON.inactive}
              color={isFocused ? activeColor : inactiveColor}
              fill={isFocused && tab.label !== 'Shops' ? activeColor : 'none'}
              strokeWidth={isFocused ? 2.4 : 1.85}
            />
          )

          // Action tabs (e.g. Create Post) trigger an overlay instead of routing.
          if (tab.onPress) {
            return (
              <MobileTabBarItem
                key={`${tab.label}-${String(tab.href)}`}
                flex={1}
                minWidth={0}
                alignSelf="stretch"
                label={tab.label}
                showLabel={showLabels}
                isFocused={isFocused}
                activeColor={activeColor}
                inactiveColor={inactiveColor}
                activePillBg={activePillBg}
                badgeBorderColor={dockSurface}
                testID={QA.bottomTab(tabTestSection, tab.label)}
                onPress={tab.onPress}
              >
                {iconNode}
              </MobileTabBarItem>
            )
          }

          return (
            <MobileTabBarItem
              key={`${tab.label}-${String(tab.href)}`}
              flex={1}
              minWidth={0}
              alignSelf="stretch"
              label={tab.label}
              showLabel={showLabels}
              isFocused={isFocused}
              activeColor={activeColor}
              inactiveColor={inactiveColor}
              activePillBg={activePillBg}
              badgeBorderColor={dockSurface}
              testID={QA.bottomTab(tabTestSection, tab.label)}
              onPress={() => pressTab(tab)}
              onPressIn={() => warmProductTabRoute(String(tab.href))}
            >
              {iconNode}
            </MobileTabBarItem>
          )
        })}
      </XStack>
    </YStack>
  )
}
