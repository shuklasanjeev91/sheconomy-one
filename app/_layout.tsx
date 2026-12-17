import { LoadProgressBar, Slot, usePathname } from 'one'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { ActivityIndicator, Platform, Pressable, Text as RNText, View } from 'react-native'
import { TamaguiProvider, Theme, YStack } from 'tamagui'
import { MetaTheme, SchemeProvider, useUserScheme } from '@vxrn/color-scheme'
import { ToastProvider, ToastViewport } from '@tamagui/toast'
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { AppGlobalHosts } from '~/components/navigation/app/AppGlobalHosts'
import config from '~/config/tamagui.config'
import { screenFillStyle } from '~/lib/platform/viewport'
import { ExternalAnalyticsScripts } from '~/components/analytics/ExternalAnalyticsScripts'
import { useAppFonts } from '~/hooks/useAppFonts'
import { SupabaseProvider } from '~/providers/SupabaseProvider'
import { RouteSeoProvider } from '~/components/seo/RouteSeo'

function AppLoadingFallback() {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 15000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View
      accessibilityLabel="Loading SHEconomy"
      style={{
        flex: 1,
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        backgroundColor: '#FFFFFF',
        gap: 12,
      }}
    >
      <ActivityIndicator size="large" color="#D81B60" />
      <RNText style={{ color: '#444444', fontSize: 14, textAlign: 'center' }}>
        {slow ? 'This is taking longer than expected. Please check your connection.' : 'Loading SHEconomy…'}
      </RNText>
      {slow && Platform.OS === 'web' ? (
        <Pressable accessibilityRole="button" onPress={() => window.location.reload()}>
          <RNText style={{ color: '#B51451', fontWeight: '600', padding: 12 }}>Try again</RNText>
        </Pressable>
      ) : null}
    </View>
  )
}

const ReduxProvider = lazy(() =>
  import('~/components/providers/AppReduxProvider').then((module) => ({
    default: module.AppReduxProvider,
  })),
)
const RegionPreferencesProvider = lazy(() =>
  import('~/lib/locale/RegionPreferencesContext').then((module) => ({
    default: module.RegionPreferencesProvider,
  })),
)
const CurrencyRatesProvider = lazy(() =>
  import('~/lib/currency/CurrencyRatesProvider').then((module) => ({
    default: module.CurrencyRatesProvider,
  })),
)
const UserLocationProvider = lazy(() =>
  import('~/lib/location/UserLocationContext').then((module) => ({
    default: module.UserLocationProvider,
  })),
)
const CartProvider = lazy(() =>
  import('~/commerce/hooks/useCart').then((module) => ({ default: module.CartProvider })),
)
const FavoritesProvider = lazy(() =>
  import('~/commerce/hooks/useFavorites').then((module) => ({
    default: module.FavoritesProvider,
  })),
)
const MarketplacePersonalizationProvider = lazy(() =>
  import('~/commerce/context/MarketplacePersonalizationContext').then((module) => ({
    default: module.MarketplacePersonalizationProvider,
  })),
)
const AppToasts = lazy(() =>
  import('~/components/ui/Toast').then((module) => ({ default: module.AppToasts })),
)

const AppShell = lazy(() =>
  import('~/components/navigation/app/AppShell').then((module) => ({
    default: module.AppShell,
  })),
)

const PushNotificationsProvider = lazy(() =>
  import('~/providers/PushNotificationsProvider').then((module) => ({
    default: module.PushNotificationsProvider,
  })),
)
const AiAssistProvider = lazy(() =>
  import('~/providers/AiAssistProvider').then((module) => ({
    default: module.AiAssistProvider,
  })),
)
const DictationProvider = lazy(() =>
  import('~/providers/DictationProvider').then((module) => ({
    default: module.DictationProvider,
  })),
)
const ScreenZoomProvider = lazy(() =>
  import('~/lib/zoom/ScreenZoomContext').then((module) => ({
    default: module.ScreenZoomProvider,
  })),
)
const ScreenZoomRoot = lazy(() =>
  import('~/components/media/ScreenZoomRoot').then((module) => ({
    default: module.ScreenZoomRoot,
  })),
)
const BiometricUnlockGate = lazy(() =>
  import('~/components/auth/BiometricUnlockGate').then((module) => ({
    default: module.BiometricUnlockGate,
  })),
)
const ConnectivityProvider = lazy(() =>
  import('~/providers/ConnectivityProvider').then((module) => ({
    default: module.ConnectivityProvider,
  })),
)

function NativeRootShell({ children }: { children: ReactNode }) {
  if (Platform.OS === 'web') {
    return <>{children}</>
  }

  const { GestureHandlerRootView } = require('react-native-gesture-handler') as typeof import('react-native-gesture-handler')
  return <GestureHandlerRootView style={{ flex: 1 }}>{children}</GestureHandlerRootView>
}

export default function Layout() {
  const routes = (
    <>
      {Platform.OS !== 'web' ? <LoadProgressBar /> : null}
      <Slot />
    </>
  )

  if (Platform.OS === 'web') {
    return (
      <html lang="en-US">
        <head>
          <meta charSet="utf-8" />
          <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
          <meta
            name="viewport"
            content="width=device-width, initial-scale=1, maximum-scale=5"
          />
          <link rel="icon" href="/favicon.png" type="image/png" sizes="48x48" />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
          <link rel="manifest" href="/manifest.webmanifest" />
          <meta name="mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />
          <meta name="apple-mobile-web-app-title" content="SHEconomy" />
          <meta name="application-name" content="SHEconomy" />
          <meta name="theme-color" content="#D81B60" />
          <meta name="apple-itunes-app" content="app-id=6499198194" />
          <MetaTheme lightColor="#fef5f9" darkColor="#1c0f14" />
          {/* Cached design-system CSS (vite outputCSS → public/tamagui.css). Avoid JS import so Vite does not fold it into the layout chunk. */}
          <link rel="stylesheet" href="/tamagui.css" />
          <meta
            name="google-site-verification"
            content="-NBqtpzczzj-BY1yV4J8jtUZZAjChrU5HUFYuYIcMtI"
          />
          <ExternalAnalyticsScripts />
          <style
            dangerouslySetInnerHTML={{
              __html: `
html, body, #root {
  width: 100%;
  max-width: 100%;
  margin: 0;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}
body {
  min-height: 100vh;
  min-height: 100dvh;
  background-color: var(--background, #fef5f9);
  color: var(--color, #1a0a12);
  font-feature-settings: 'kern' 1, 'liga' 1;
}
@media (max-width: 1020px) {
  html, body {
    height: 100%;
    overflow: hidden;
  }
}
@media (min-width: 1021px) {
  /*
   * Document scroll must live on html only. If body also gets overflow-x/y
   * (even overflow-x: clip + overflow-y: auto), Chromium treats body as a
   * scrollport and position:sticky on cart/checkout order summary never pins.
   */
  html {
    height: auto !important;
    max-height: none !important;
    min-height: 100vh;
    min-height: 100dvh;
    overflow-x: clip;
    overflow-y: auto !important;
    scroll-behavior: smooth;
  }
  body {
    height: auto !important;
    max-height: none !important;
    min-height: 100vh;
    min-height: 100dvh;
    overflow: visible !important;
  }
  /* Sticky footer: shell fills the viewport so footer sits after content (or at bottom when short). */
  #root {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
  }
  /* Hard guarantees — never let Yoga/Tamagui clamp document pages or float the footer. */
  [data-app-shell-document="true"] {
    display: flex !important;
    flex-direction: column !important;
    flex: 1 0 auto !important;
    min-height: 100dvh !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
  }
  [data-app-shell-main="true"] {
    flex: 1 0 auto !important;
    height: auto !important;
    max-height: none !important;
    min-height: auto !important;
    overflow: visible !important;
  }
  [data-commerce-footer="true"],
  footer[data-commerce-footer="true"] {
    position: relative !important;
    flex: 0 0 auto !important;
    margin-top: auto !important;
    width: 100% !important;
    z-index: 2;
  }
  [data-listing-grid="true"],
  [data-shop-grid="true"] {
    display: grid !important;
    width: 100% !important;
    align-content: start !important;
  }
}
::selection {
  background: rgba(216, 27, 96, 0.22);
  color: inherit;
}
a {
  text-decoration: none;
}
img {
  max-width: 100%;
}
.listing-html-content {
  width: 100%;
  color: inherit;
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
}
.listing-html-content p {
  margin: 0 0 14px;
}
.listing-html-content ul,
.listing-html-content ol {
  margin: 0 0 14px;
  padding-left: 1.25rem;
}
.listing-html-content li {
  margin-bottom: 6px;
}
.listing-html-content h1,
.listing-html-content h2,
.listing-html-content h3,
.listing-html-content h4 {
  margin: 0 0 12px;
  color: inherit;
  line-height: 1.35;
}
.listing-html-content a {
  color: var(--color9, #D81B60);
  text-decoration: underline;
}
.listing-html-content strong,
.listing-html-content b {
  font-weight: 600;
}
.listing-html-content img {
  border-radius: 8px;
  margin: 8px 0 16px;
}
.t_unmounted .is_View,
.t_unmounted .is_Text,
.t_unmounted .is_Pressable,
.t_unmounted .is_ScrollView,
.t_unmounted .is_Spinner,
.t_unmounted [role="progressbar"] {
  opacity: 1 !important;
  transform: none !important;
  visibility: visible !important;
}
@keyframes heroProgress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
`,
            }}
          />
        </head>

        <body>
          <noscript><p style={{ padding: 24, textAlign: 'center' }}>Enable JavaScript and reload to open SHEconomy.</p></noscript>
          {/* Above every provider: a throw in one of them unmounts the whole root and paints a blank page. */}
          <AppErrorBoundary scope="Root">
            <SafeAreaProvider>
              <AppProviders>{routes}</AppProviders>
            </SafeAreaProvider>
          </AppErrorBoundary>
        </body>
      </html>
    )
  }

  return (
    <AppErrorBoundary scope="Root">
      <NativeRootShell>
        <SafeAreaProvider>
          <AppProviders>{routes}</AppProviders>
        </SafeAreaProvider>
      </NativeRootShell>
    </AppErrorBoundary>
  )
}

function AppProviders({ children }: { children: React.ReactNode }) {
  useAppFonts()
  const insets = useSafeAreaInsets()
  const pathname = usePathname()
  const isAuthRoute =
    pathname === '/login' ||
    pathname === '/log-in' ||
    pathname === '/sign-in' ||
    pathname === '/signin' ||
    pathname === '/sign-up' ||
    pathname === '/signup' ||
    pathname === '/logout' ||
    pathname === '/log-out' ||
    pathname.startsWith('/auth/')
  const isSearchRoute = pathname === '/search' || pathname.startsWith('/search/')
  const deferGlobalHosts =
    isAuthRoute || isSearchRoute

  if (Platform.OS === 'web' && (isAuthRoute || isSearchRoute)) {
    return (
      <Suspense fallback={<AppLoadingFallback />}>
        <ReduxProvider>
          <SupabaseProvider>
            <SchemeProvider>
              <ThemedApp>
                {isAuthRoute ? (
                  <AppErrorBoundary scope="AuthRoute">
                    <RouteSeoProvider>{children}</RouteSeoProvider>
                  </AppErrorBoundary>
                ) : (
                  <CartProvider>
                    <FavoritesProvider>
                      <MarketplacePersonalizationProvider>
                        <AppErrorBoundary scope="SearchRoute">
                          <RouteSeoProvider>{children}</RouteSeoProvider>
                        </AppErrorBoundary>
                      </MarketplacePersonalizationProvider>
                    </FavoritesProvider>
                  </CartProvider>
                )}
              </ThemedApp>
            </SchemeProvider>
          </SupabaseProvider>
        </ReduxProvider>
      </Suspense>
    )
  }

  return (
    <Suspense fallback={<AppLoadingFallback />}>
      <ReduxProvider>
        <SupabaseProvider>
          <RegionPreferencesProvider>
            <UserLocationProvider>
              <CurrencyRatesProvider>
                <PushNotificationsProvider>
                  <SchemeProvider>
                    <ThemedApp>
                      <CartProvider>
                        <FavoritesProvider>
                          <MarketplacePersonalizationProvider>
                          {/* Dictation must wrap AiAssistProvider — the SHERPA sheet
                              renders as a sibling of provider children. */}
                            <DictationProvider>
                              <AiAssistProvider>
                                <ScreenZoomProvider>
                                  <ScreenZoomRoot>
                                    <BiometricUnlockGate>
                                      <ConnectivityProvider>
                                        <AppErrorBoundary scope="AppShell">
                                          <RouteSeoProvider>
                                            {!deferGlobalHosts ? <AppGlobalHosts /> : null}
                                            <Suspense fallback={<AppLoadingFallback />}>
                                              <AppShell>{children}</AppShell>
                                            </Suspense>
                                          </RouteSeoProvider>
                                        </AppErrorBoundary>
                                      </ConnectivityProvider>
                                    </BiometricUnlockGate>
                                  </ScreenZoomRoot>
                                </ScreenZoomProvider>
                              </AiAssistProvider>
                            </DictationProvider>
                          </MarketplacePersonalizationProvider>
                        </FavoritesProvider>
                      </CartProvider>
                    </ThemedApp>
                  </SchemeProvider>
                </PushNotificationsProvider>
              </CurrencyRatesProvider>
            </UserLocationProvider>
          </RegionPreferencesProvider>
        </SupabaseProvider>
      </ReduxProvider>
    </Suspense>
  )
}

function ThemedApp({ children }: { children: React.ReactNode }) {
  const userScheme = useUserScheme()
  const insets = useSafeAreaInsets()

  return (
    <TamaguiProvider
      config={config}
      defaultTheme={userScheme.value}
      // Themes/tokens come from public/tamagui.css — do not re-inject on SSR (multi-MB HTML).
      disableInjectCSS
    >
      <Theme name={userScheme.value}>
        <YStack
          flex={Platform.OS === 'web' ? undefined : 1}
          flexGrow={Platform.OS === 'web' ? 1 : undefined}
          flexShrink={0}
          width="100%"
          style={
            Platform.OS === 'web'
              ? {
                  ...screenFillStyle(),
                  display: 'flex',
                  flexDirection: 'column',
                  flex: '1 0 auto',
                }
              : undefined
          }
        >
          <ToastProvider swipeDirection="horizontal" duration={4000} native={false}>
            {children}
            {/* Viewport hosts the portal the toast renders into — mount it first. */}
            <ToastViewport
              top={Platform.OS === 'web' ? '$8' : insets.top + 8}
              left={0}
              right={0}
            />
            <Suspense fallback={null}>
              <AppToasts />
            </Suspense>
          </ToastProvider>
        </YStack>
      </Theme>
    </TamaguiProvider>
  )
}