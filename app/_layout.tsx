import { LoadProgressBar, Slot, usePathname } from 'one'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Platform } from 'react-native'
import { TamaguiProvider, Theme, YStack } from 'tamagui'
import { MetaTheme, SchemeProvider, useUserScheme } from '@vxrn/color-scheme'
import { ToastProvider, ToastViewport } from '@tamagui/toast'
import { lazy, Suspense, type ReactNode } from 'react'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'
import { AppGlobalHosts } from '~/components/navigation/app/AppGlobalHosts'
import { APP_FONT_FAMILY_WEB } from '~/config/fonts'
import config from '~/config/tamagui.config'
import '~/lib/brand/register-suspense-fallback'
import { screenFillStyle } from '~/lib/platform/viewport'
import { ExternalAnalyticsScripts } from '~/components/analytics/ExternalAnalyticsScripts'
import { useAppFonts } from '~/hooks/useAppFonts'
import { SupabaseProvider } from '~/providers/SupabaseProvider'
import { RouteSeoProvider } from '~/components/seo/RouteSeo'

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
html {
  font-size: 16px;
}
body, button, input, textarea, select, option {
  font-family: ${APP_FONT_FAMILY_WEB};
  letter-spacing: -0.01em;
}
body {
  min-height: 100vh;
  min-height: 100dvh;
  background-color: var(--background, #fef5f9);
  color: var(--color, #1a0a12);
  font-size: 15px;
  line-height: 1.55;
  font-feature-settings: 'kern' 1, 'liga' 1, 'ss01' 1;
}
/* Tamagui RN-web text nodes — open tracking for Figtree across every route/tab. */
[class*="is_Text"],
[class*="font_body"],
[class*="font_heading"] {
  letter-spacing: -0.01em;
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
/* Marketplace prose — full card width, justified body (every route/tab). */
.listing-html-content,
.sheconomy-prose {
  display: block;
  box-sizing: border-box;
  width: 100% !important;
  max-width: 100% !important;
  color: var(--color, #1a0a12);
  font-family: ${APP_FONT_FAMILY_WEB};
  font-size: 15px;
  font-weight: 400;
  line-height: 1.65;
  letter-spacing: -0.01em;
  text-align: justify;
  text-justify: inter-word;
  hyphens: auto;
  word-break: break-word;
  overflow-wrap: anywhere;
  -webkit-font-smoothing: antialiased;
}
.listing-html-content p,
.sheconomy-prose p {
  margin: 0 0 14px;
  width: 100%;
  max-width: 100%;
  text-align: justify;
  text-justify: inter-word;
}
.listing-html-content p:last-child,
.sheconomy-prose p:last-child {
  margin-bottom: 0;
}
.listing-html-content ul,
.listing-html-content ol,
.sheconomy-prose ul,
.sheconomy-prose ol {
  margin: 0 0 14px;
  padding-left: 1.2rem;
  width: 100%;
  max-width: 100%;
  text-align: justify;
}
.listing-html-content li,
.sheconomy-prose li {
  margin: 0 0 8px;
  line-height: 1.6;
  text-align: justify;
}
.listing-html-content h1,
.listing-html-content h2,
.listing-html-content h3,
.listing-html-content h4,
.sheconomy-prose h1,
.sheconomy-prose h2,
.sheconomy-prose h3,
.sheconomy-prose h4 {
  margin: 0 0 10px;
  color: inherit;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.35;
  text-align: left;
}
.listing-html-content a,
.sheconomy-prose a {
  color: var(--color9, #D81B60);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.listing-html-content strong,
.listing-html-content b,
.sheconomy-prose strong,
.sheconomy-prose b {
  font-weight: 700;
}
.listing-html-content img,
.sheconomy-prose img {
  border-radius: 10px;
  margin: 8px 0 14px;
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
    <NativeRootShell>
      <AppErrorBoundary scope="Root">
        <SafeAreaProvider>
          <AppProviders>{routes}</AppProviders>
        </SafeAreaProvider>
      </AppErrorBoundary>
    </NativeRootShell>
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
      <Suspense fallback={<SoftLoadFallback />}>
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
    <Suspense fallback={<SoftLoadFallback />}>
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
                                            <Suspense fallback={<SoftLoadFallback />}>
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