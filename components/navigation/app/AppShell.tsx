import { lazy, Suspense, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { usePathname } from 'one'

import { YStack } from '~/components/ui'
import { AppAccessGate } from '~/components/auth/AppAccessGate'
import { ScreenFill, NativeSafeArea } from '~/components/layout'
import { AppBarScrollProvider } from '~/components/navigation/AppBarScrollContext'
import { DesktopScrollTracker } from '~/components/navigation/DesktopScrollTracker'
import { CommerceDesktopFooter } from '~/commerce/navigation/CommerceDesktopFooter'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useAuthScreen } from '~/hooks/useAuthScreen'
import { useKeyboardBottomInset } from '~/hooks/useKeyboardVisible'
import {
  isAdminPath,
  isChatConversationPath,
  isChatPath,
  isCommercePath,
  isCommunityPath,
  isCreateShopPath,
  isVendorPath,
} from '~/lib/routes'
import { authViewportStyle } from '~/components/auth/auth-layout'
import { appShellStyle, lockedAppShellStyle, meetingViewportStyle } from '~/lib/platform/viewport'
import { useAppUi } from '~/lib/theme/useAppUi'

import { AiAssistFab } from '~/components/ai/AiAssistFab'
import { ChatActionsHost } from '~/chat/components/ChatActionsHost'
import { IncomingCallHost } from '~/chat/components/IncomingCallHost'
import { CommunityComposerHost } from '~/community/components/CommunityComposerHost'
import { ImageCropHost } from '~/components/media/ImageCropHost'
import { InstantMeetingHost } from '~/co-work/components/InstantMeetingHost'
import { ProfileOnboardingNudge } from '~/components/auth/ProfileOnboardingNudge'
import { GenderVerificationHost } from '~/components/gender-verification/GenderVerificationHost'
import { GlobalSessionHost } from '~/components/session/GlobalSessionHost'
import { BindRecentMeetingCodes } from '~/components/session/BindRecentMeetingCodes'
import { useInstantMeetingSession } from '~/co-work/lib/instant-meeting-session'
import { useGlobalSession, shouldUseChromelessShell } from '~/lib/session/global-session'

import { WarmTopTabRoutes } from '~/components/navigation/app/WarmTopTabRoutes'

const AppDesktopHeader = lazy(() =>
  import('~/components/navigation/app/AppDesktopHeader').then((module) => ({
    default: module.AppDesktopHeader,
  })),
)
const AppMobileBottomTabs = lazy(() =>
  import('~/components/navigation/app/AppMobileBottomTabs').then((module) => ({
    default: module.AppMobileBottomTabs,
  })),
)
const AppMobileHeader = lazy(() =>
  import('~/components/navigation/app/AppMobileHeader').then((module) => ({
    default: module.AppMobileHeader,
  })),
)

type AppShellProps = {
  children: ReactNode
}

function useChromelessRoute() {
  const pathname = usePathname()
  const instantMeeting = useInstantMeetingSession()
  const globalSession = useGlobalSession()
  // Full-screen meeting lobby + live room — no app header/tabs (Co-Work).
  // Minimized / PiP sessions keep normal chrome so other tabs stay usable.
  const embedPayuReturn =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    pathname.startsWith('/orders/payu-return') &&
    new URLSearchParams(window.location.search).get('embed') === '1'

  if (embedPayuReturn) return true

  return shouldUseChromelessShell({
    pathname,
    instantMeetingOpen: !!instantMeeting,
    globalPresentation: globalSession?.presentation ?? null,
  })
}


function useCompactMobileTopBar() {
  const pathname = usePathname()
  if (
    pathname === '/' ||
    pathname === '/community' ||
    pathname === '/chat' ||
    pathname === '/class' ||
    pathname === '/class/video' ||
    pathname === '/class/audio' ||
    pathname === '/co-work'
  ) {
    return false
  }

  return (
    pathname.startsWith('/shop/') ||
    pathname.startsWith('/listing/') ||
    pathname.startsWith('/category/') ||
    pathname.startsWith('/browse/') ||
    pathname.startsWith('/search') ||
    pathname.startsWith('/favorites') ||
    pathname.startsWith('/cart') ||
    pathname.startsWith('/checkout') ||
    pathname.startsWith('/create-my-shop') ||
    pathname.startsWith('/vendor') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/legal') ||
    pathname.startsWith('/help') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/notifications') ||
    pathname.startsWith('/blog') ||
    pathname.startsWith('/community/') ||
    pathname.startsWith('/class/') ||
    pathname.startsWith('/co-work/') ||
    pathname.startsWith('/chat/')
  )
}

/** Global app chrome — header, footer, and bottom tabs on every section. */
export function AppShell({ children }: AppShellProps) {
  const ui = useAppUi()
  const { isDesktop, isDesktopWeb } = useAppLayout()
  const pathname = usePathname()
  const chromeless = useChromelessRoute()
  const authScreen = useAuthScreen()
  const isSellerLanding = pathname === '/sellerlanding' || pathname.startsWith('/sellerlanding/')
  const compactMobileTopBar = useCompactMobileTopBar()
  const showCommerceFooter =
    isDesktopWeb &&
    isCommercePath(pathname) &&
    !isCreateShopPath(pathname) &&
    !isAdminPath(pathname) &&
    pathname !== '/checkout'

  // Chat + Community are pane apps: lock the shell so side rails stay sticky
  // while only the center column scrolls (Home, Network, Jobs, …).
  // Class / co-work / commerce keep PageScroll (document on desktop web).
  const lockViewport = isChatPath(pathname) || isCommunityPath(pathname)
  /** Desktop web document pages: window scroll; main column flexes on short pages. */
  const documentDesktop = Platform.OS === 'web' && isDesktopWeb && !lockViewport
  const stretchMainContent =
    lockViewport || Platform.OS !== 'web' || !isDesktopWeb
  const clipShellOverflow =
    lockViewport || Platform.OS !== 'web' || !isDesktopWeb
  // Open conversations keep the app header (shared back); hide bottom tabs only.
  const chatConversationMobile = !isDesktop && isChatConversationPath(pathname)
  // Manage Shop uses its own top bar + bottom tabs — hide marketplace header.
  const hideMobileHeader = !isDesktop && isVendorPath(pathname)

  const keyboardHeight = useKeyboardBottomInset()
  const isKeyboardOpen = keyboardHeight > 0

  const useChromelessLayout = chromeless || authScreen.chromeless
  // Meeting overlay owns its own safe-area padding (header/dock). Wrapping the
  // shell in top+bottom SafeArea left white/black letterbox rails on phones.
  const meetingEdgeToEdge = chromeless && !authScreen.chromeless
  const showMobileBottomTabs = !isDesktop && !chatConversationMobile && !isSellerLanding
  const safeEdges = meetingEdgeToEdge
    ? ([] as const)
    : isKeyboardOpen
      ? (['top'] as const)
      : useChromelessLayout
        ? (['top', 'bottom'] as const)
        : !showMobileBottomTabs && !chatConversationMobile
          ? (['top', 'bottom'] as const)
          : (['top'] as const)

  return (
    <NativeSafeArea edges={[...safeEdges]}>
      <AppAccessGate>
        {/*
          One relative root so InstantMeetingHost / GlobalSessionHost / ImageCropHost
          survive chromeless ↔ chrome flips. Dual mounts used to remount the media room and
          land Maximize on Join Meeting.
        */}
        <YStack
          // Document-scroll commerce pages must NOT use flex:1 + minHeight:0 — that
          // collapses to 0px inside an auto-height parent, so the footer paints over
          // the listing grid and the window cannot grow/scroll.
          flex={documentDesktop && !useChromelessLayout ? undefined : 1}
          flexGrow={documentDesktop && !useChromelessLayout ? 1 : undefined}
          flexShrink={documentDesktop && !useChromelessLayout ? 0 : undefined}
          width="100%"
          maxWidth="100%"
          position="relative"
          minHeight={documentDesktop && !useChromelessLayout ? undefined : 0}
          // Give absolute overlays (InstantMeetingHost) a real viewport box on web
          // document-scroll pages when a live meeting is open / chromeless.
          style={
            Platform.OS === 'web' && useChromelessLayout
              ? ({ minHeight: '100dvh', height: '100dvh', overflow: 'hidden' } as const)
              : documentDesktop
                ? ({ flex: '1 0 auto', minHeight: '100dvh' } as const)
                : undefined
          }
        >
          {useChromelessLayout ? (
            <ScreenFill
              flex={1}
              width="100%"
              maxWidth="100%"
              backgroundColor={ui.background}
              overflow="hidden"
              paddingBottom={Platform.OS !== 'web' ? keyboardHeight : 0}
              style={
                authScreen.chromeless && !chromeless
                  ? authViewportStyle()
                  : meetingViewportStyle()
              }
            >
              {children}
            </ScreenFill>
          ) : documentDesktop ? (
            // Plain DOM column — Tamagui/Yoga flex shells can under-measure wrapped
            // grids and park the footer mid-page over product cards.
            <AppBarScrollProvider>
              <DesktopScrollTracker />
              <div
                data-app-shell-document="true"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  flex: '1 0 auto',
                  width: '100%',
                  maxWidth: '100%',
                  minHeight: '100dvh',
                  height: 'auto',
                  maxHeight: 'none',
                  overflow: 'visible',
                  position: 'relative',
                  backgroundColor: ui.background,
                }}
              >
                {isDesktop ? (
                  <Suspense fallback={null}>
                    <AppDesktopHeader />
                  </Suspense>
                ) : null}
                <ProfileOnboardingNudge />
                <div
                  data-app-shell-main="true"
                  style={{
                    flex: '1 0 auto',
                    width: '100%',
                    maxWidth: '100%',
                    minHeight: 'auto',
                    height: 'auto',
                    maxHeight: 'none',
                    overflow: 'visible',
                    position: 'relative',
                    zIndex: 0,
                  }}
                >
                  {children}
                </div>
                <WarmTopTabRoutes />
                {showCommerceFooter ? <CommerceDesktopFooter /> : null}
                <CommunityComposerHost />
                <ChatActionsHost />
              </div>
            </AppBarScrollProvider>
          ) : (
            <AppBarScrollProvider>
              <DesktopScrollTracker />
              <ScreenFill
                flex={stretchMainContent ? 1 : undefined}
                flexDirection="column"
                position="relative"
                backgroundColor={ui.background}
                overflow={clipShellOverflow ? 'hidden' : 'visible'}
                paddingBottom={Platform.OS !== 'web' ? keyboardHeight : 0}
                style={
                  lockViewport ? lockedAppShellStyle() : appShellStyle(isDesktopWeb)
                }
              >
                {isDesktop ? (
                  <Suspense fallback={null}>
                    <AppDesktopHeader />
                  </Suspense>
                ) : null}
                {!isDesktop && !hideMobileHeader ? (
                  <Suspense fallback={null}>
                    <AppMobileHeader minimal={compactMobileTopBar || chatConversationMobile} />
                  </Suspense>
                ) : null}
                <ProfileOnboardingNudge />
                <YStack
                  flexGrow={1}
                  flexShrink={0}
                  flex={stretchMainContent ? 1 : undefined}
                  width="100%"
                  maxWidth="100%"
                  minHeight={stretchMainContent ? 0 : undefined}
                  position="relative"
                  zIndex={0}
                >
                  {children}
                </YStack>
                <WarmTopTabRoutes />
                {!isDesktop && !chatConversationMobile && !isSellerLanding ? (
                  <Suspense fallback={null}>
                    <AppMobileBottomTabs />
                  </Suspense>
                ) : null}
                <CommunityComposerHost />
                <ChatActionsHost />
              </ScreenFill>
            </AppBarScrollProvider>
          )}

          <IncomingCallHost />
          <BindRecentMeetingCodes />
          <InstantMeetingHost />
          <GlobalSessionHost />
          <AiAssistFab />
          {/* Mount last so crop sits above InstantMeetingHost (z 96k) during live meetings. */}
          <ImageCropHost />
        </YStack>
      </AppAccessGate>
      {/* Outside the gate so an intent redirect can still open the modal. */}
      <GenderVerificationHost suspended={meetingEdgeToEdge} />
    </NativeSafeArea>
  )
}
