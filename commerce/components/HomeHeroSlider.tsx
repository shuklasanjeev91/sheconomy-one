import { useCallback, useEffect, useRef, useState } from 'react'
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native'

import type { Href } from 'one'
import { AppLink } from '~/components/navigation/AppLink'
import { Animated, Linking, Platform, StyleSheet, useWindowDimensions } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'

import { brandColors } from '~/config/brand-colors'
import { BrandGradient, Button, Icons, Image, ScrollView, Text, XStack, YStack } from '~/components/ui'
import { BRAND_NAME, HOME_LCP_IMAGE_URL } from '~/config/brand'
import type { CommerceStats, HomeHeroImageSet } from '~/commerce/lib/commerce'
import { commerceRoutes } from '~/lib/routes'
import { ANDROID_PLAY_STORE_URL, IOS_APP_STORE_URL } from '~/lib/platform/open-in-app'
import { useAppLayout } from '~/hooks/useAppLayout'
import { useAppUi } from '~/lib/theme/useAppUi'
import { motion } from '~/lib/theme/motion'
import { feedback } from '~/lib/platform/feedback'
import { useThemedShadowStyle } from '~/lib/theme/useThemedShadowStyle'
import { radius } from '~/config/tokens'
import type { gradients } from '~/config/tokens'

const isWeb = Platform.OS === 'web'

export type HomeHeroSlideAction = {
  label: string
  url: string
  tone?: 'light' | 'outline'
}

export type HomeHeroSlide = {
  id: Exclude<keyof HomeHeroImageSet, 'categoryHref'> | 'sell' | 'app'
  eyebrow: string
  title: string
  subtitle: string
  cta: string
  href: Href
  gradient: keyof typeof gradients
  images: string[]
  /** External CTAs (App Store / Play) — replaces the single in-app link when set. */
  actions?: HomeHeroSlideAction[]
}

type HomeHeroSliderProps = {
  slides: HomeHeroSlide[]
}

const AUTO_ADVANCE_MS = 7000
/** After a swipe, let the slide the user landed on settle before auto-advance takes over again. */
const RESUME_AFTER_TOUCH_MS = 4000
const EMPTY_HERO_IMAGES: HomeHeroImageSet = {
  shops: [],
  physical: [],
  digital: [],
  trending: [],
  sell: [],
  categories: [],
  products: [],
  categoryHref: null,
}

/** Native cold start can paint a cached home payload older than the current slide schema. */
function normalizeHeroImages(images?: Partial<HomeHeroImageSet> | null): HomeHeroImageSet {
  return {
    shops: images?.shops ?? [],
    physical: images?.physical ?? [],
    digital: images?.digital ?? [],
    trending: images?.trending ?? [],
    sell: images?.sell ?? [],
    categories: images?.categories ?? [],
    products: images?.products ?? [],
    categoryHref: images?.categoryHref ?? null,
  }
}

export function buildHomeHeroSlides(
  stats: CommerceStats,
  options?: {
    includeSellerSlide?: boolean
    /** Web desktop only — app CTAs must not be the mobile LCP candidate. */
    includeAppSlide?: boolean
    /** Force a static first-slide image (web LCP). Defaults to HOME_LCP_IMAGE_URL on web. */
    lcpImageUrl?: string | null
    images?: HomeHeroImageSet | Partial<HomeHeroImageSet> | null
  },
): HomeHeroSlide[] {
  const images = normalizeHeroImages(options?.images ?? EMPTY_HERO_IMAGES)
  const slides: HomeHeroSlide[] = []
  const lcpUrl =
    options?.lcpImageUrl === null
      ? null
      : options?.lcpImageUrl || (isWeb ? HOME_LCP_IMAGE_URL : null)
  const fallbackArt = (urls: string[]) =>
    urls.length ? urls : lcpUrl ? [lcpUrl] : []

  // Lead with category + product promo art so the home hero feels like a campaign.
  if (images.categories.length > 0) {
    slides.push({
      id: 'categories',
      eyebrow: 'Shop by category',
      title: 'Browse what you love',
      subtitle:
        stats.total_active_listings > 0
          ? `Handpicked aisles with ${formatCount(stats.total_active_listings)} products from women-led shops`
          : 'Handpicked aisles from women-led shops',
      cta: 'Explore categories',
      href: (images.categoryHref ?? commerceRoutes.browse('featured')) as Href,
      gradient: 'brand',
      images: images.categories,
    })
  } else if (lcpUrl) {
    // Cold web paint before category covers resolve — static preloaded LCP asset.
    slides.push({
      id: 'shops',
      eyebrow: 'Curated marketplace',
      title: 'Discover women-led shops',
      subtitle:
        stats.shops_with_listings > 0
          ? `${formatCount(stats.shops_with_listings)} unique storefronts on ${BRAND_NAME}`
          : `Women-led storefronts on ${BRAND_NAME}`,
      cta: 'Shop now',
      href: commerceRoutes.shops,
      gradient: 'brand',
      images: [lcpUrl],
    })
  }

  if (images.products.length > 0) {
    slides.push({
      id: 'products',
      eyebrow: 'Featured products',
      title: 'Fresh picks for you',
      subtitle:
        stats.total_featured_listings > 0
          ? `${formatCount(stats.total_featured_listings)} featured finds ready to add to cart`
          : `Standout products from ${BRAND_NAME} sellers`,
      cta: 'Shop products',
      href: commerceRoutes.browse('featured'),
      gradient: 'brandSubtle',
      images: images.products,
    })
  }

  if (!slides.some((slide) => slide.id === 'shops')) {
    slides.push({
      id: 'shops',
      eyebrow: 'Curated marketplace',
      title: 'Discover women-led shops',
      subtitle:
        stats.shops_with_listings > 0
          ? `${formatCount(stats.shops_with_listings)} unique storefronts on ${BRAND_NAME}`
          : `Women-led storefronts on ${BRAND_NAME}`,
      cta: 'Shop now',
      href: commerceRoutes.shops,
      gradient: 'brand',
      images: fallbackArt(images.shops),
    })
  }

  slides.push(
    {
      id: 'physical',
      eyebrow: 'Ships nationwide',
      title: 'Physical products, delivered',
      subtitle:
        stats.physical_listings > 0
          ? `${formatCount(stats.physical_listings)} listings ready to ship across India`
          : 'Physical products ready to ship across India',
      cta: 'Browse physical',
      href: commerceRoutes.browse('physical'),
      gradient: 'brandSubtle',
      images: fallbackArt(images.physical),
    },
    {
      id: 'digital',
      eyebrow: 'Instant access',
      title: 'Digital goods in seconds',
      subtitle:
        stats.digital_listings > 0
          ? `${formatCount(stats.digital_listings)} digital listings available now`
          : 'Digital goods available instantly',
      cta: 'Explore digital',
      href: commerceRoutes.browse('digital'),
      gradient: 'brand',
      images: fallbackArt(images.digital),
    },
    {
      id: 'trending',
      eyebrow: 'Community picks',
      title: 'Popular right now',
      subtitle: `Trending finds from ${BRAND_NAME} sellers`,
      cta: 'See trending',
      href: commerceRoutes.browse('trending'),
      gradient: 'brandSubtle',
      images: fallbackArt(images.trending),
    },
  )

  if (options?.includeSellerSlide) {
    slides.push({
      id: 'sell',
      eyebrow: 'Start selling',
      title: 'Open your shop today',
      subtitle: `Reach shoppers nationwide on ${BRAND_NAME} in minutes`,
      cta: 'Open your shop',
      href: commerceRoutes.createShop,
      gradient: 'brand',
      images: fallbackArt(images.sell.length ? images.sell : images.shops),
    })
  }

  // App CTAs last (desktop web only) — never the first mobile LCP candidate.
  if (options?.includeAppSlide) {
    slides.push({
      id: 'app',
      eyebrow: 'Mobile app',
      title: 'Shop on iPhone or Android',
      subtitle: `Take ${BRAND_NAME} with you — browse shops, track orders, and check out on the go.`,
      cta: 'Get the app',
      href: commerceRoutes.home,
      gradient: 'brandSubtle',
      images: fallbackArt(images.products.length ? images.products : images.shops),
      actions: [
        { label: 'App Store', url: IOS_APP_STORE_URL, tone: 'light' },
        { label: 'Google Play', url: ANDROID_PLAY_STORE_URL, tone: 'outline' },
      ],
    })
  }

  return slides
}

export function HomeHeroSlider({ slides }: HomeHeroSliderProps) {
  const ui = useAppUi()
  const { isDesktop, isTablet, gutter } = useAppLayout()
  const { width: windowWidth } = useWindowDimensions()
  const heroShadow = useThemedShadowStyle('lg')
  const [activeIndex, setActiveIndex] = useState(0)
  const [viewportWidth, setViewportWidth] = useState(0)
  // Pause auto-advance briefly so the first (LCP) slide stays stable for Lighthouse.
  const [paused, setPaused] = useState(isWeb)
  const scrollRef = useRef<ScrollView>(null)
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!isWeb) return
    const timer = setTimeout(() => setPaused(false), 4000)
    return () => clearTimeout(timer)
  }, [])

  // Phone gets extra height so the copy can bottom-align over the dark part of the
  // gradient (the native treatment) without colliding with the pagination bar.
  const slideHeight = isDesktop ? 360 : isTablet ? 280 : 220
  const density: HeroDensity = isDesktop ? 'desktop' : isTablet ? 'tablet' : 'phone'
  const showNav = slides.length > 1
  // On mobile/tablet, the hero is an inset card with horizontal padding so we
  // subtract those gutters from the window width for correct per-slide sizing.
  const mobileInset = isDesktop ? 0 : isTablet ? 12 : 12
  const slideWidth = viewportWidth || (isWeb ? '100%' : windowWidth - mobileInset * 2)

  const goTo = useCallback(
    (index: number) => {
      if (!viewportWidth || slides.length === 0) return
      const next = ((index % slides.length) + slides.length) % slides.length
      scrollRef.current?.scrollTo({ x: next * viewportWidth, animated: true })
      setActiveIndex(next)
    },
    [slides.length, viewportWidth],
  )

  useEffect(() => {
    if (!showNav || paused || !viewportWidth) return
    const timer = setInterval(() => {
      goTo(activeIndex + 1)
    }, AUTO_ADVANCE_MS)
    return () => clearInterval(timer)
  }, [activeIndex, goTo, paused, showNav, viewportWidth])

  const clearResumeTimer = useCallback(() => {
    if (resumeTimer.current) {
      clearTimeout(resumeTimer.current)
      resumeTimer.current = null
    }
  }, [])

  const pause = useCallback(() => {
    clearResumeTimer()
    setPaused(true)
  }, [clearResumeTimer])

  const resume = useCallback(() => {
    clearResumeTimer()
    setPaused(false)
  }, [clearResumeTimer])

  const resumeAfterTouch = useCallback(() => {
    clearResumeTimer()
    resumeTimer.current = setTimeout(() => setPaused(false), RESUME_AFTER_TOUCH_MS)
  }, [clearResumeTimer])

  useEffect(() => clearResumeTimer, [clearResumeTimer])

  const selectSlide = useCallback(
    (index: number) => {
      void feedback('selection')
      goTo(index)
    },
    [goTo],
  )

  if (slides.length === 0) return null

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!viewportWidth) return
    const index = Math.round(event.nativeEvent.contentOffset.x / viewportWidth)
    if (index !== activeIndex && index >= 0 && index < slides.length) {
      setActiveIndex(index)
    }
  }

  function handleMomentumEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!viewportWidth) return
    const index = Math.round(event.nativeEvent.contentOffset.x / viewportWidth)
    if (index !== activeIndex && index >= 0 && index < slides.length) {
      void feedback('selection')
      setActiveIndex(index)
    }
  }

  return (
    <YStack
      width="100%"
      paddingHorizontal={isDesktop ? gutter : isTablet ? 12 : 12}
      paddingTop={isDesktop ? 0 : 8}
      onMouseEnter={isWeb ? pause : undefined}
      onMouseLeave={isWeb ? resume : undefined}
      {...(isWeb
        ? {
            onKeyDown: (event: { key: string }) => {
              if (event.key === 'ArrowLeft') goTo(activeIndex - 1)
              if (event.key === 'ArrowRight') goTo(activeIndex + 1)
            },
            tabIndex: 0,
            role: 'region',
            'aria-label': 'Featured highlights',
            'aria-roledescription': 'carousel',
          }
        : {})}
    >
      <YStack
        width="100%"
        position="relative"
        borderRadius={isDesktop ? radius.surface : radius.card}
        overflow="hidden"
        borderWidth={isDesktop ? 1 : 0}
        borderColor={ui.borderSubtle}
        style={isDesktop ? heroShadow : undefined}
        onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
        onTouchStart={pause}
        onTouchEnd={resumeAfterTouch}
        onTouchCancel={resumeAfterTouch}
      >
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          onMomentumScrollEnd={isWeb ? undefined : handleMomentumEnd}
          decelerationRate="fast"
          overScrollMode="never"
          scrollEventThrottle={16}
          width="100%"
          height={slideHeight}
        >
          {slides.map((slide, index) => (
            <HeroSlidePanel
              key={slide.id}
              slide={slide}
              width={slideWidth}
              height={slideHeight}
              density={density}
              isActive={index === activeIndex}
              ui={ui}
            />
          ))}
        </ScrollView>

        {showNav ? (
          <>
            {isDesktop ? (
              <>
                <HeroNavButton direction="prev" onPress={() => goTo(activeIndex - 1)} left={16} />
                <HeroNavButton direction="next" onPress={() => goTo(activeIndex + 1)} right={16} />
              </>
            ) : null}

            <HeroPagination
              slides={slides}
              activeIndex={activeIndex}
              onSelect={selectSlide}
              paused={paused}
              autoAdvanceMs={AUTO_ADVANCE_MS}
            />
          </>
        ) : null}
      </YStack>
    </YStack>
  )
}

type HeroDensity = 'phone' | 'tablet' | 'desktop'

type HeroSlidePanelProps = {
  slide: HomeHeroSlide
  width: number | string
  height: number
  density: HeroDensity
  isActive: boolean
  ui: ReturnType<typeof useAppUi>
}

function HeroSlidePanel({ slide, width, height, density, isActive, ui }: HeroSlidePanelProps) {
  const isDesktop = density === 'desktop'
  const isPhone = density === 'phone'

  return (
    <YStack width={width} height={height} position="relative" overflow="hidden">
      <HeroBackdrop slide={slide} isDesktop={isDesktop} isActive={isActive} />

      <HeroScrim isDesktop={isDesktop} />

      <XStack
        flex={1}
        width="100%"
        height="100%"
        // Desktop keeps the copy centered next to the thumb strip; phone/tablet
        // sit it at the bottom over the darkest band of the scrim.
        alignItems={isDesktop ? 'center' : 'flex-end'}
        justifyContent="space-between"
        paddingHorizontal={isDesktop ? 48 : isPhone ? 16 : 26}
        paddingVertical={isDesktop ? 40 : isPhone ? 14 : 28}
        paddingBottom={isDesktop ? 52 : isPhone ? 38 : 52}
        gap={isDesktop ? 32 : 0}
        zIndex={2}
      >
        <YStack
          flex={1}
          gap={isDesktop ? '$4' : isPhone ? '$1.5' : '$3'}
          maxWidth={isDesktop ? 520 : 720}
          justifyContent={isDesktop ? 'center' : 'flex-end'}
          {...motion.fadeUp}
          opacity={isActive ? 1 : 0.92}
        >
          <XStack
            alignSelf="flex-start"
            paddingHorizontal={isPhone ? 9 : 12}
            paddingVertical={isPhone ? 3 : 6}
            borderRadius={radius.pill}
            backgroundColor="rgba(255,255,255,0.14)"
            borderWidth={1}
            borderColor="rgba(255,255,255,0.22)"
            {...(Platform.OS === 'web'
              ? { style: { backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' } }
              : {})}
          >
            <Text
              fontSize={isPhone ? 9 : 11}
              fontWeight="700"
              color="rgba(255,255,255,0.95)"
              letterSpacing={1.2}
              textTransform="uppercase"
            >
              {slide.eyebrow}
            </Text>
          </XStack>

          <YStack gap={isPhone ? '$1' : '$2'}>
            <Text
              fontSize={isDesktop ? 42 : isPhone ? 20 : 30}
              fontWeight="800"
              color="white"
              letterSpacing={isDesktop ? -1.2 : isPhone ? -0.4 : -0.8}
              lineHeight={isDesktop ? 46 : isPhone ? 24 : 34}
            >
              {slide.title}
            </Text>
            <Text
              fontSize={isDesktop ? 17 : isPhone ? 12 : 15}
              color="rgba(255,255,255,0.88)"
              lineHeight={isDesktop ? 26 : isPhone ? 16 : 22}
              maxWidth={480}
              numberOfLines={isPhone ? 2 : undefined}
            >
              {slide.subtitle}
            </Text>
          </YStack>

          {slide.actions?.length ? (
            <XStack gap={isPhone ? '$2' : '$2.5'} flexWrap="wrap" alignItems="center">
              {slide.actions.map((action) => {
                const isLight = action.tone !== 'outline'
                return (
                  <Button
                    key={action.label}
                    tone={isLight ? 'primary' : 'outline'}
                    size={isDesktop ? '$4' : '$3'}
                    borderRadius={radius.pill}
                    backgroundColor={isLight ? 'white' : 'transparent'}
                    borderColor="rgba(255,255,255,0.85)"
                    color={isLight ? brandColors.primary : 'white'}
                    paddingHorizontal={isDesktop ? 22 : isPhone ? 12 : 18}
                    hoverStyle={{ opacity: 0.94, scale: 1.02 }}
                    pressStyle={{ opacity: 0.88, scale: 0.98 }}
                    iconAfter={
                      isLight ? (
                        <Icons.ArrowRight
                          size={isPhone ? 14 : 18}
                          color={brandColors.primary}
                          strokeWidth={2.4}
                        />
                      ) : undefined
                    }
                    onPress={() => void Linking.openURL(action.url)}
                    accessibilityLabel={action.label}
                  >
                    {action.label}
                  </Button>
                )
              })}
            </XStack>
          ) : (
            <AppLink href={slide.href} asChild>
              <Button
                tone="primary"
                size={isDesktop ? '$4' : '$3'}
                borderRadius={radius.pill}
                alignSelf="flex-start"
                backgroundColor="white"
                color={brandColors.primary}
                paddingHorizontal={isDesktop ? 24 : isPhone ? 14 : 20}
                hoverStyle={{ opacity: 0.94, scale: 1.02 }}
                pressStyle={{ opacity: 0.88, scale: 0.98 }}
                iconAfter={
                  <Icons.ArrowRight
                    size={isPhone ? 14 : 18}
                    color={brandColors.primary}
                    strokeWidth={2.4}
                  />
                }
              >
                {slide.cta}
              </Button>
            </AppLink>
          )}
        </YStack>

        {isDesktop && isActive ? <HeroThumbStrip images={slide.images} /> : null}
      </XStack>
    </YStack>
  )
}

/**
 * Darkens the photo enough for white text to stay legible. Native used to flat-fill
 * a single dark wash here, which read as a grey blanket over the image; it now gets
 * the same top-to-bottom falloff the web build has.
 */
function HeroScrim({ isDesktop }: { isDesktop: boolean }) {
  if (isWeb) {
    return (
      <YStack
        position="absolute"
        top={0}
        left={0}
        right={0}
        bottom={0}
        zIndex={1}
        pointerEvents="none"
        style={{
          background: isDesktop
            ? 'linear-gradient(100deg, rgba(12, 6, 10, 0.88) 0%, rgba(12, 6, 10, 0.52) 42%, rgba(216, 27, 96, 0.22) 100%)'
            : 'linear-gradient(180deg, rgba(12, 6, 10, 0.55) 0%, rgba(12, 6, 10, 0.82) 55%, rgba(12, 6, 10, 0.92) 100%)',
        }}
      />
    )
  }

  return (
    <LinearGradient
      colors={['rgba(12, 6, 10, 0.30)', 'rgba(12, 6, 10, 0.72)', 'rgba(12, 6, 10, 0.94)']}
      locations={[0, 0.52, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      pointerEvents="none"
      style={[StyleSheet.absoluteFillObject, styles.scrim]}
    />
  )
}

function HeroBackdrop({
  slide,
  isDesktop,
  isActive,
}: {
  slide: HomeHeroSlide
  isDesktop: boolean
  isActive: boolean
}) {
  const primary = slide.images[0]
  // Only the active slide loads a photo (LCP candidate on mobile web). Inactive
  // slides stay gradient-only so carousel neighbors don't steal bandwidth.
  if (!primary || !isActive) {
    return <BrandGradient variant={slide.gradient} width="100%" height="100%" position="absolute" />
  }

  return (
    <YStack position="absolute" top={0} left={0} right={0} bottom={0} overflow="hidden">
      <Image
        src={primary}
        alt=""
        width="100%"
        height="100%"
        objectFit="cover"
        loading="eager"
        fetchPriority="high"
        position="absolute"
        // Mobile gets a higher opacity so the hero photo is vivid and clearly
        // readable behind the gradient scrim. Desktop keeps a subtle wash so
        // the heavy left-to-right gradient can carry the brand colour.
        opacity={isDesktop ? 0.72 : 0.82}
        {...(Platform.OS === 'web'
          ? {
              style: {
                transform: 'scale(1.04)',
                transformOrigin: 'center center',
              },
            }
          : {})}
      />
      <BrandGradient
        variant={slide.gradient}
        width="100%"
        height="100%"
        position="absolute"
        // Lighter brand overlay on mobile so the photo shows through clearly.
        opacity={isDesktop ? 0.35 : 0.20}
      />
    </YStack>
  )
}

function HeroThumbStrip({ images }: { images: string[] }) {
  const thumbs = images.slice(1, 4)
  if (thumbs.length === 0) return null

  return (
    <YStack
      width={148}
      gap={10}
      padding={10}
      borderRadius={radius.card}
      backgroundColor="rgba(255,255,255,0.1)"
      borderWidth={1}
      borderColor="rgba(255,255,255,0.18)"
      flexShrink={0}
      {...(Platform.OS === 'web'
        ? { style: { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } }
        : {})}
    >
      {thumbs.map((url, index) => (
        <YStack
          key={`${url}-${index}`}
          width="100%"
          height={index === 0 ? 88 : 72}
          position="relative"
          borderRadius={14}
          overflow="hidden"
          borderWidth={1}
          borderColor="rgba(255,255,255,0.28)"
        >
          <Image src={url} alt="" width="100%" height="100%" objectFit="cover" />
        </YStack>
      ))}
    </YStack>
  )
}

function HeroNavButton({
  direction,
  onPress,
  left,
  right,
}: {
  direction: 'prev' | 'next'
  onPress: () => void
  left?: number
  right?: number
}) {
  const Icon = direction === 'prev' ? Icons.ChevronLeft : Icons.ChevronRight

  return (
    <XStack
      position="absolute"
      top="50%"
      left={left}
      right={right}
      y={-22}
      width={44}
      height={44}
      borderRadius={radius.pill}
      alignItems="center"
      justifyContent="center"
      backgroundColor="rgba(255,255,255,0.16)"
      borderWidth={1}
      borderColor="rgba(255,255,255,0.28)"
      cursor="pointer"
      zIndex={4}
      hoverStyle={{ backgroundColor: 'rgba(255,255,255,0.26)', scale: 1.04 }}
      pressStyle={{ opacity: 0.85, scale: 0.96 }}
      animation="quick"
      onPress={onPress}
      aria-label={direction === 'prev' ? 'Previous slide' : 'Next slide'}
      {...(Platform.OS === 'web'
        ? { style: { backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' } }
        : {})}
    >
      <Icon size={22} color="white" strokeWidth={2.2} />
    </XStack>
  )
}

function HeroPagination({
  slides,
  activeIndex,
  onSelect,
  paused,
  autoAdvanceMs,
}: {
  slides: HomeHeroSlide[]
  activeIndex: number
  onSelect: (index: number) => void
  paused: boolean
  autoAdvanceMs: number
}) {
  return (
    <XStack
      position="absolute"
      bottom={0}
      left={0}
      right={0}
      paddingHorizontal={16}
      paddingBottom={12}
      paddingTop={20}
      alignItems="center"
      justifyContent="space-between"
      gap={12}
      pointerEvents="box-none"
      zIndex={3}
      {...(isWeb
        ? {
            style: {
              background: 'linear-gradient(180deg, transparent 0%, rgba(12, 6, 10, 0.55) 100%)',
            },
          }
        : {})}
    >
      {isWeb ? null : (
        <LinearGradient
          colors={['rgba(12, 6, 10, 0)', 'rgba(12, 6, 10, 0.55)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFillObject}
        />
      )}

      <XStack gap={8} alignItems="center" pointerEvents="auto">
        {slides.map((slide, index) => {
          const isActive = index === activeIndex
          return (
            <YStack
              key={slide.id}
              height={6}
              width={isActive ? 28 : 8}
              borderRadius={999}
              // The active pill is a translucent track so the progress fill inside
              // it is actually visible; it used to be white-on-white.
              backgroundColor="rgba(255,255,255,0.38)"
              cursor="pointer"
              animation="quick"
              // 6px dots — grow the tap area into the bar's own padding.
              hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
              onPress={() => onSelect(index)}
              overflow="hidden"
              aria-label={`Go to slide ${index + 1}`}
            >
              {isActive ? (
                <HeroDotProgress
                  restartKey={activeIndex}
                  paused={paused}
                  autoAdvanceMs={autoAdvanceMs}
                />
              ) : null}
            </YStack>
          )
        })}
      </XStack>

      <Text fontSize={12} fontWeight="600" color="rgba(255,255,255,0.82)" letterSpacing={0.4}>
        {activeIndex + 1} / {slides.length}
      </Text>
    </XStack>
  )
}

function HeroDotProgress({
  restartKey,
  paused,
  autoAdvanceMs,
}: {
  restartKey: number
  paused: boolean
  autoAdvanceMs: number
}) {
  if (isWeb) {
    return (
      <YStack
        height="100%"
        width="100%"
        backgroundColor="white"
        {...(paused
          ? {}
          : {
              animation: 'none',
              style: {
                animation: `heroProgress ${autoAdvanceMs}ms linear forwards`,
                transformOrigin: 'left center',
              },
            })}
      />
    )
  }

  return (
    <HeroDotProgressNative
      restartKey={restartKey}
      paused={paused}
      autoAdvanceMs={autoAdvanceMs}
    />
  )
}

function HeroDotProgressNative({
  restartKey,
  paused,
  autoAdvanceMs,
}: {
  restartKey: number
  paused: boolean
  autoAdvanceMs: number
}) {
  const progress = useRef(new Animated.Value(0)).current

  useEffect(() => {
    // The auto-advance interval restarts from zero whenever it unpauses, so the
    // fill has to restart with it rather than resume from where it stopped.
    if (paused) {
      progress.setValue(1)
      return
    }

    progress.setValue(0)
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: autoAdvanceMs,
      useNativeDriver: false,
    })
    animation.start()

    return () => animation.stop()
  }, [autoAdvanceMs, paused, progress, restartKey])

  return (
    <Animated.View
      style={[
        styles.dotFill,
        { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
      ]}
    />
  )
}

const styles = StyleSheet.create({
  scrim: { zIndex: 1 },
  dotFill: { height: '100%', backgroundColor: 'white' },
})

function formatCount(value: number) {
  return new Intl.NumberFormat('en-IN').format(value)
}
