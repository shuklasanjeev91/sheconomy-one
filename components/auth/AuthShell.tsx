import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { AuthBenefitsCarousel } from '~/components/auth/AuthBenefitsCarousel'
import { AuthBrandLogo } from '~/components/auth/AuthBrandLogo'
import { AuthOnboarding } from '~/components/auth/AuthOnboarding'
import { AUTH_COPY } from '~/components/auth/auth-copy'
import { AUTH_LAYOUT, authHeroStyle, authPageStyle, authViewportStyle, useAuthLayout } from '~/components/auth/auth-layout'
import { AuthBackButton } from '~/components/auth/AuthBackButton'
import { NativeBootPlaceholder } from '~/components/brand/NativeBootPlaceholder'
import { PageRail } from '~/components/layout/FullWidthLayout'
import {
  Icons,
  ScrollView,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { usePathname } from 'one'
import { APP_LAYOUT } from '~/lib/layout/constants'
import {
  hasSeenAppOnboarding,
  markAppOnboardingSeen,
} from '~/lib/onboarding/first-launch'
import { elevatedCardStyle } from '~/lib/theme/surfaces'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useAuthDesktopLayout } from '~/hooks/useAuthDesktopLayout'
import { useAppUi, useIsDarkTheme } from '~/lib/theme/useAppUi'
import { useThemedShadowStyle } from '~/lib/theme/useThemedShadowStyle'

function DesktopAuthLayout({
  children,
  footer,
  returnTo,
}: {
  children: ReactNode
  footer?: ReactNode
  returnTo?: string | null
}) {
  return (
    <YStack flex={1} width="100%" height="100%" minHeight={0} overflow="hidden" style={authViewportStyle()}>
      <XStack flex={1} width="100%" height="100%" alignItems="stretch" overflow="hidden">
        <YStack flex={1} width="50%" maxWidth="50%" height="100%" minHeight={0} minWidth={0}>
          <DesktopMarketingPanel returnTo={returnTo} />
        </YStack>
        <DesktopAuthFormColumn footer={footer}>{children}</DesktopAuthFormColumn>
      </XStack>
    </YStack>
  )
}

type AuthShellProps = {
  children: ReactNode
  footer?: ReactNode
  /** Where "Back" should try to go when the route is guest-accessible. */
  returnTo?: string | null
}

function TrustBadges({ light = false }: { light?: boolean }) {
  const layout = useAuthLayout()
  const ui = useAppUi()

  return (
    <XStack gap="$2" flexWrap="wrap">
      {AUTH_COPY.trustBadges.map((label) => (
        <XStack
          key={label}
          alignItems="center"
          gap={6}
          paddingVertical={6}
          paddingHorizontal={12}
          borderRadius={AUTH_LAYOUT.pillRadius}
          backgroundColor={light ? layout.glassBg : ui.chip}
          borderWidth={1}
          borderColor={light ? layout.glassBorder : ui.borderSubtle}
        >
          <Icons.ShieldCheck size={14} color={light ? 'white' : ui.brand} />
          <Text fontSize={12} fontWeight="700" color={light ? layout.trustText : ui.text} letterSpacing={0.15}>
            {label}
          </Text>
        </XStack>
      ))}
    </XStack>
  )
}

function AuthFormCard({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const ui = useAppUi()
  const isDark = useIsDarkTheme()
  const shadow = useThemedShadowStyle('md')
  const layout = useAuthLayout()

  return (
    <YStack
      width="100%"
      borderRadius={AUTH_LAYOUT.cardRadius}
      backgroundColor={ui.surface}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      padding="$5"
      gap="$4"
      style={{
        ...elevatedCardStyle(ui, 'md', isDark ? 'dark' : 'light'),
        ...(Platform.OS === 'web' ? { boxShadow: layout.formShadow } : shadow),
      }}
    >
      {children}
      {footer}
    </YStack>
  )
}

function DesktopMarketingPanel({ returnTo }: { returnTo?: string | null }) {
  const layout = useAuthLayout()
  const { gutter } = useAppLayout()

  return (
    <YStack
      flex={1}
      width="100%"
      height="100%"
      minHeight={0}
      padding={gutter}
      paddingVertical="$8"
      justifyContent="space-between"
      gap="$6"
      overflow="hidden"
      position="relative"
      style={authHeroStyle(layout, 'desktop')}
    >
      <YStack gap="$6" zIndex={1} width="100%" maxWidth="100%">
        <XStack alignItems="center" justifyContent="space-between" gap="$3">
          <AuthBrandLogo />
          <AuthBackButton variant="light" returnTo={returnTo} />
        </XStack>
        <YStack gap="$3">
          <Text color="white" fontSize={36} fontWeight="800" lineHeight={42} letterSpacing={-1}>
            {AUTH_COPY.heroHeadline}
          </Text>
          <Text color={layout.trustText} fontSize={16} lineHeight={25}>
            {AUTH_COPY.heroSubline}
          </Text>
        </YStack>
        <TrustBadges light />
        <AuthBenefitsCarousel />
      </YStack>
      <Text color={layout.trustMuted} fontSize={13} lineHeight={20} zIndex={1}>
        Trusted by women entrepreneurs across India — secure access, real community, real growth.
      </Text>
    </YStack>
  )
}

function MobileAuthFormView({
  children,
  footer,
  returnTo,
}: {
  children: ReactNode
  footer?: ReactNode
  returnTo?: string | null
}) {
  const ui = useAppUi()
  const pathname = usePathname()
  const { gutter, safeTop, safeBottom, isDesktop, mobileTabBarOffset } = useAppLayout()
  // Guest gates such as /wallet and /checkout keep marketplace header + tabs.
  // Extra safe-area padding then clips Continue behind the tab bar on iPad.
  const nestedInAppChrome =
    Platform.OS !== 'web' &&
    !isDesktop &&
    pathname !== '/sign-in' &&
    pathname !== '/login' &&
    pathname !== '/log-in'

  return (
    <YStack
      flex={1}
      width="100%"
      height="100%"
      minHeight={0}
      backgroundColor={ui.background}
      style={authViewportStyle()}
    >
      <ScrollView
        flex={1}
        width="100%"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: gutter,
          paddingTop: nestedInAppChrome ? 12 : Math.max(safeTop, 12),
          paddingBottom: nestedInAppChrome
            ? mobileTabBarOffset + 16
            : Math.max(safeBottom, 20) + 8,
        }}
      >
        <XStack
          width="100%"
          alignItems="center"
          justifyContent="flex-start"
          minHeight={40}
          marginBottom="$2"
          zIndex={20}
        >
          <AuthBackButton showLabel={false} returnTo={returnTo} />
        </XStack>
        <YStack alignItems="center" width="100%" paddingVertical="$4" marginBottom="$3" gap="$2">
          <AuthBrandLogo />
        </YStack>
        <PageRail maxWidth={APP_LAYOUT.maxFormWidth} centered gap="$4" width="100%" alignSelf="center">
          <YStack gap="$1" width="100%" alignItems="center">
            <Text fontSize={22} fontWeight="800" color={ui.text} letterSpacing={-0.4} textAlign="center">
              {AUTH_COPY.title}
            </Text>
            <Text fontSize={14} color={ui.textMuted} lineHeight={21} textAlign="center">
              {AUTH_COPY.subtitle}
            </Text>
          </YStack>
          <AuthFormCard footer={footer}>{children}</AuthFormCard>
        </PageRail>
      </ScrollView>
    </YStack>
  )
}

function DesktopAuthFormColumn({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const ui = useAppUi()
  const layout = useAuthLayout()
  const { gutter } = useAppLayout()

  return (
    <YStack
      flex={1}
      width="50%"
      maxWidth="50%"
      height="100%"
      minHeight={0}
      backgroundColor={ui.background}
      style={authPageStyle(layout)}
    >
      <ScrollView
        flex={1}
        width="100%"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: gutter,
          paddingVertical: 32,
        }}
      >
        <PageRail maxWidth={APP_LAYOUT.maxFormWidth} centered gap="$5" width="100%" alignSelf="center">
          <YStack alignItems="center" width="100%" marginBottom="$1">
            <AuthBrandLogo />
          </YStack>
          <YStack gap="$1.5" width="100%">
            <Text fontSize={30} fontWeight="800" color={ui.text} letterSpacing={-0.8} lineHeight={36}>
              {AUTH_COPY.title}
            </Text>
            <Text fontSize={15} color={ui.textMuted} lineHeight={23}>
              {AUTH_COPY.subtitle}
            </Text>
          </YStack>
          <AuthFormCard footer={footer}>{children}</AuthFormCard>
        </PageRail>
      </ScrollView>
    </YStack>
  )
}

/** Full-screen auth shell — desktop 50/50 split; mobile/tablet onboarding then form. */
export function AuthShell({ children, footer, returnTo }: AuthShellProps) {
  const isDesktopLayout = useAuthDesktopLayout()
  // Web SSR/first paint must include the form. Native still waits so returning
  // users do not flash onboarding. Compact web keeps the form so Lighthouse LCP
  // is the sign-in screen rather than a post-hydration intro carousel.
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(() =>
    Platform.OS === 'web' ? true : null,
  )

  useEffect(() => {
    if (Platform.OS === 'web') return
    let cancelled = false
    void hasSeenAppOnboarding()
      .then((seen) => {
        if (!cancelled) setOnboardingComplete(seen)
      })
      .catch(() => {
        if (!cancelled) setOnboardingComplete(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function finishOnboarding() {
    setOnboardingComplete(true)
    void markAppOnboardingSeen()
  }

  if (isDesktopLayout) {
    return (
      <DesktopAuthLayout footer={footer} returnTo={returnTo}>
        {children}
      </DesktopAuthLayout>
    )
  }

  // Neutral boot placeholder — never brand-magenta (stuck splash look).
  if (onboardingComplete === null) {
    return <NativeBootPlaceholder />
  }

  if (!onboardingComplete) {
    return <AuthOnboarding variant="auth" onFinish={finishOnboarding} returnTo={returnTo} />
  }

  return (
    <MobileAuthFormView footer={footer} returnTo={returnTo}>
      {children}
    </MobileAuthFormView>
  )
}
