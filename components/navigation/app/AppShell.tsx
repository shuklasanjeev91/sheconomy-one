import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { usePathname } from 'one'

import { YStack } from '~/components/ui/chrome'
import { InteractionMount } from '~/components/InteractionMount'
import { AppAccessGate } from '~/components/auth/AppAccessGate'
import { ScreenFill } from '~/components/layout/ScreenFill'
import { NativeSafeArea } from '~/components/layout/NativeSafeArea'
import { AppBarScrollProvider } from '~/components/navigation/AppBarScrollContext'
import { DesktopScrollTracker } from '~/components/navigation/DesktopScrollTracker'
import { CommerceDesktopFooter } from '~/commerce/navigation/CommerceDesktopFooter'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { useAuthScreen } from '~/hooks/useAuthScreen'
import { useKeyboardBottomInset } from '~/hooks/useKeyboardVisible'
import {
  isAdminPath,
  isChatConversationPath,
  isChatPath,
  isCommercePath,
  isCommunityPath,
  isCreateShopPath,
  isSellerLandingPath,
  isVendorPath,
} from '~/lib/routes'
import { authViewportStyle } from '~/components/auth/auth-layout'
import { appShellStyle, lockedAppShellStyle, meetingViewportStyle } from '~/lib/platform/viewport'
import { useAppUi } from '~/lib/theme/useAppUi'

import { ProfileOnboardingNudge } from '~/components/auth/ProfileOnboardingNudge'
import { useInstantMeetingSession } from '~/co-work/lib/instant-meeting-session'
import { useGlobalSession, shouldUseChromelessShell } from '~/lib/session/global-session'
import { useSupabase } from '~/providers/SupabaseProvider'

const AiAssistFab = lazy(() =>
  import('~/components/ai/AiAssistFab').then((module) => ({ default: module.AiAssistFab })),
)
const ChatActionsHost = lazy(() =>
  import('~/chat/components/ChatActionsHost').then((module) => ({
    default: module.ChatActionsHost,
  })),
)
const IncomingCallHost = lazy(() =>
  import('~/chat/components/IncomingCallHost').then((module) => ({
    default: module.IncomingCallHost,
  })),
)
const CommunityComposerHost = lazy(() =>
  import('~/community/components/CommunityComposerHost').then((module) => ({
    default: module.CommunityComposerHost,
  })),
)
const ImageCropHost = lazy(() =>
  import('~/components/media/ImageCropHost').then((module) => ({
    default: module.ImageCropHost,
  })),
)
const InstantMeetingHost = lazy(() =>
  import('~/co-work/components/InstantMeetingHost').then((module) => ({
    default: module.InstantMeetingHost,
  })),
)
const GenderVerificationHost = lazy(() =>
  import('~/components/gender-verification/GenderVerificationHost').then((module) => ({
    default: module.GenderVerificationHost,
  })),
)
const GlobalSessionHost = lazy(() =>
  import('~/components/session/GlobalSessionHost').then((module) => ({
    default: module.GlobalSessionHost,
  })),
)
const BindRecentMeetingCodes = lazy(() =>
  import('~/components/session/BindRecentMeetingCodes').then((module) => ({
    default: module.BindRecentMeetingCodes,
  })),
)

import { WarmTopTabRoutes } from '~/components/navigation/app/WarmTopTabRoutes'
import { AppDesktopHeader } from '~/components/navigation/app/AppDesktopHeader'
import { AppMobileBottomTabs } from '~/components/navigation/app/AppMobileBottomTabs'
import { AppMobileHeader } from '~/components/navigation/app/AppMobileHeader'

function DeferredShellHosts({
  community,
  chat,
}: {
  community: boolean
  chat: boolean
}) {
  const hosts = (
    <Suspense fallback={null}>
      {community ? <CommunityComposerHost /> : null}
      {chat ? <ChatActionsHost /> : null}
    </Suspense>
  )
  if (Platform.OS !== 'web') {
    return (
      <Suspense fallback={null}>
        <CommunityComposerHost />
        <ChatActionsHost />
      </Suspense>
    )
  }
  if (community || chat) return hosts
  return (
    <InteractionMount>
      <Suspense fallback={null}>
        <CommunityComposerHost />
        <ChatActionsHost />
      </Suspense>
    </InteractionMount>
  )
}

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
  const { user } = useSupabase()
  const { isDesktop, isDesktopWeb, mobileTabBarOffset, mobileHeaderHeight, safeTop } = useAppLayout()
  const [nativeHeaderHeight, setNativeHeaderHeight] = useState(mobileHeaderHeight)
  const [nativeTabHeight, setNativeTabHeight] = useState(mobileTabBarOffset + 16)
  const [nativeShellLaidOut, setNativeShellLaidOut] = useState(0)
  const { height: windowHeight } = useStableWindowDimensions()
  const nativeShellHeight =
    Platform.OS === 'web'
      ? undefined
      : nativeShellLaidOut > 0
        ? nativeShellLaidOut
        : Math.max(320, Math.round(windowHeight - safeTop))
  const pathname = usePathname()
  const chromeless = useChromelessRoute()
  const authScreen = useAuthScreen()
  const isSellerLanding = isSellerLandingPath(pathname)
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
  const liveMediaRoute =
    pathname.startsWith('/co-work') ||
    pathname.startsWith('/cowork') ||
    pathname.startsWith('/chat')
  const deferGlobalHosts = Platform.OS === 'web' && !liveMediaRoute
  const globalHosts = (
    <>
      {user ? (
        <>
          <IncomingCallHost />
          <BindRecentMeetingCodes />
          <InstantMeetingHost />
          <GlobalSessionHost />
        </>
      ) : null}
      <AiAssistFab />
      <ImageCropHost />
    </>
  )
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
              {Platform.OS === 'web' ? (
                <div
                  role="main"
                  style={{ display: 'flex', flex: 1, minHeight: '100%', width: '100%' }}
                >
                  {children}
                </div>
              ) : (
                children
              )}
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
                {isDesktop || Platform.OS === 'web' ? <AppDesktopHeader /> : null}
                <ProfileOnboardingNudge />
                <div
                  data-app-shell-main="true"
                  role="main"
                  style={{
                    flex: '1 0 auto',
                    width: '100%',
                    maxWidth: '100%',
                    minHeight: '60vh',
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
                <DeferredShellHosts
                  community={isCommunityPath(pathname)}
                  chat={isChatPath(pathname)}
                />
              </div>
            </AppBarScrollProvider>
          ) : (
            <AppBarScrollProvider>
              <DesktopScrollTracker />
              {Platform.OS !== 'web' ? (
                <View
                  onLayout={(event) => {
                    const next = Math.round(event.nativeEvent.layout.height)
                    if (next > 0 && next !== nativeShellLaidOut) setNativeShellLaidOut(next)
                  }}
                  style={{
                    flex: 1,
                    minHeight: 0,
                    width: '100%',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    backgroundColor: ui.background,
                    paddingBottom: keyboardHeight,
                  }}
                >
                  <View
                    onLayout={(event) => {
                      const next = Math.round(event.nativeEvent.layout.height)
                      if (next !== nativeHeaderHeight) setNativeHeaderHeight(next)
                    }}
                  >
                    {!hideMobileHeader ? (
                      <AppMobileHeader minimal={compactMobileTopBar || chatConversationMobile} />
                    ) : null}
                    <ProfileOnboardingNudge />
                  </View>
                  <View
                    style={{
                      height: Math.max(
                        240,
                        (nativeShellHeight ?? 0) -
                          nativeHeaderHeight -
                          keyboardHeight -
                          (!chatConversationMobile && !isSellerLanding && !isKeyboardOpen
                            ? nativeTabHeight
                            : 0),
                      ),
                      maxHeight: Math.max(
                        240,
                        (nativeShellHeight ?? 0) -
                          nativeHeaderHeight -
                          keyboardHeight -
                          (!chatConversationMobile && !isSellerLanding && !isKeyboardOpen
                            ? nativeTabHeight
                            : 0),
                      ),
                      flexGrow: 0,
                      flexShrink: 0,
                      width: '100%',
                      overflow: 'hidden',
                    }}
                  >
                    {children}
                  </View>
                  <WarmTopTabRoutes />
                  {!chatConversationMobile && !isSellerLanding && !isKeyboardOpen ? (
                    <View
                      onLayout={(event) => {
                        const next = Math.round(event.nativeEvent.layout.height)
                        if (next > 0 && next !== nativeTabHeight) setNativeTabHeight(next)
                      }}
                      style={{
                        width: '100%',
                        flexShrink: 0,
                      }}
                    >
                      <AppMobileBottomTabs />
                    </View>
                  ) : null}
                  <DeferredShellHosts
                    community={isCommunityPath(pathname)}
                    chat={isChatPath(pathname)}
                  />
                </View>
              ) : (
              <ScreenFill
                flex={stretchMainContent ? 1 : undefined}
                flexDirection="column"
                position="relative"
                backgroundColor={ui.background}
                overflow={clipShellOverflow ? 'hidden' : 'visible'}
                paddingBottom={0}
                style={lockViewport ? lockedAppShellStyle() : appShellStyle(isDesktopWeb)}
              >
                {isDesktop || Platform.OS === 'web' ? <AppDesktopHeader /> : null}
                {(!isDesktop || Platform.OS === 'web') && !hideMobileHeader ? (
                  <AppMobileHeader minimal={compactMobileTopBar || chatConversationMobile} />
                ) : null}
                <ProfileOnboardingNudge />
                <div
                  role="main"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    flexGrow: 1,
                    flexShrink: 1,
                    flex: stretchMainContent ? 1 : undefined,
                    width: '100%',
                    maxWidth: '100%',
                    minHeight: stretchMainContent ? 0 : '60vh',
                    position: 'relative',
                    zIndex: 0,
                  }}
                >
                  {children}
                </div>
                <WarmTopTabRoutes />
                {(!isDesktop || Platform.OS === 'web') && !chatConversationMobile && !isSellerLanding ? (
                  <AppMobileBottomTabs />
                ) : null}
                {showCommerceFooter ? <CommerceDesktopFooter /> : null}
                <DeferredShellHosts
                  community={isCommunityPath(pathname)}
                  chat={isChatPath(pathname)}
                />
              </ScreenFill>
              )}
            </AppBarScrollProvider>
          )}

          {deferGlobalHosts ? (
            <InteractionMount>
              <Suspense fallback={null}>{globalHosts}</Suspense>
            </InteractionMount>
          ) : (
            <Suspense fallback={null}>{globalHosts}</Suspense>
          )}
        </YStack>
      </AppAccessGate>
      {/* Outside the gate so an intent redirect can still open the modal. */}
      {user && deferGlobalHosts ? (
        <InteractionMount>
          <Suspense fallback={null}>
            <GenderVerificationHost suspended={meetingEdgeToEdge} />
          </Suspense>
        </InteractionMount>
      ) : user ? (
        <Suspense fallback={null}>
          <GenderVerificationHost suspended={meetingEdgeToEdge} />
        </Suspense>
      ) : null}
    </NativeSafeArea>
  )
}
