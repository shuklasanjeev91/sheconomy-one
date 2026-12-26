import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import {
  Avatar,
  Button,
  Icons,
  Image,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { VerifiedTick } from '~/components/verification/VerifiedTick'
import { ShopActionButtons } from '~/commerce/components/ShopActionButtons'
import { SellerTrustStrip } from '~/commerce/components/SellerTrustStrip'
import { StarRating } from '~/commerce/components/StarRating'
import type { ReviewSummary } from '~/commerce/lib/reviews'
import { AppLink } from '~/components/navigation/AppLink'
import { ShareButton } from '~/components/share/ShareButton'
import { WhatsAppShareButton } from '~/components/share/WhatsAppShareButton'
import { useAppLayout } from '~/hooks/useAppLayout'
import { getShopShareUrl } from '~/lib/share'
import { commerceRoutes } from '~/lib/routes'
import { isGoogleDriveMediaUrl } from '~/lib/media/cdn-url'
import { useAppUi } from '~/lib/theme/useAppUi'

import { toTitleCase } from '~/lib/text-case'
type ShopHeroProps = {
  shopId: string
  shopName: string
  logoUrl?: string | null
  description?: string | null
  verified?: boolean
  ownerVerified?: boolean | null
  ownerBlueVerified?: boolean | null
  reviewSummary?: ReviewSummary
  hasReviews: boolean
  listingsCount: number | null
  country?: string | null
  websiteUrl?: string | null
  ownerUserId?: string | null
  shopSlug: string
}

/**
 * Maker storefront header.
 * Logo overlap uses reserved padding so layout height never collapses
 * (avoids Follow / ratings painting over tabs + product grid).
 */
export function ShopHero({
  shopId,
  shopName,
  logoUrl,
  description,
  verified,
  ownerVerified,
  ownerBlueVerified,
  reviewSummary,
  hasReviews,
  listingsCount,
  country,
  websiteUrl,
  ownerUserId,
  shopSlug,
}: ShopHeroProps) {
  const ui = useAppUi()
  const { isDesktop } = useAppLayout()
  const bannerHeight = isDesktop ? 160 : 100
  const logoSize = isDesktop ? 88 : 72
  const logoOverlap = Math.round(logoSize / 2)
  const rating = Number(reviewSummary?.averageRating ?? 0)
  const reviewCount = reviewSummary?.totalReviews ?? 0
  const [logoFailed, setLogoFailed] = useState(false)
  const [logoLoaded, setLogoLoaded] = useState(false)
  const showLogo = Boolean(logoUrl) && !logoFailed && !isGoogleDriveMediaUrl(logoUrl)

  useEffect(() => {
    setLogoFailed(false)
    setLogoLoaded(false)
    if (!logoUrl) return
    const timer = setTimeout(() => {
      setLogoLoaded((loaded) => {
        if (!loaded) setLogoFailed(true)
        return loaded
      })
    }, 3500)
    return () => clearTimeout(timer)
  }, [logoUrl])

  return (
    <YStack
      width="100%"
      backgroundColor={ui.surface}
      borderBottomWidth={1}
      borderBottomColor={ui.borderSubtle}
      overflow="hidden"
      zIndex={1}
    >
      {isDesktop ? (
        <XStack
          paddingHorizontal={24}
          paddingTop="$3"
          paddingBottom="$2"
          gap="$2"
          alignItems="center"
          flexWrap="wrap"
        >
          <Crumb href={commerceRoutes.home} label="Home" />
          <Icons.ChevronRight size={12} color={ui.textMuted} />
          <Crumb href={commerceRoutes.shops} label="Shops" />
          <Icons.ChevronRight size={12} color={ui.textMuted} />
          <Text fontSize={13} color={ui.text} fontWeight="600" numberOfLines={1} flexShrink={1}>
            {toTitleCase(shopName)}
          </Text>
        </XStack>
      ) : null}

      <YStack
        width="100%"
        height={bannerHeight}
        overflow="hidden"
        backgroundColor={ui.imagePlaceholder}
        position="relative"
      >
        {showLogo ? (
          <Image
            src={logoUrl}
            width="100%"
            height="100%"
            objectFit="cover"
            onError={() => setLogoFailed(true)}
            onLoad={() => setLogoLoaded(true)}
          />
        ) : (
          <YStack
            width="100%"
            height="100%"
            backgroundColor={ui.brand}
            style={
              Platform.OS === 'web'
                ? {
                    background: `linear-gradient(90deg, ${ui.brandDark} 0%, ${ui.brand} 45%, ${ui.brandLight} 100%)`,
                  }
                : undefined
            }
          />
        )}
        {Platform.OS === 'web' ? (
          <YStack
            position="absolute"
            inset={0}
            style={{
              background: 'linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.28) 100%)',
            }}
          />
        ) : (
          <YStack position="absolute" inset={0} backgroundColor="rgba(0,0,0,0.2)" />
        )}
      </YStack>

      {/* paddingTop reserves logo overlap so sibling sections don't collide */}
      <YStack
        width="100%"
        paddingHorizontal={isDesktop ? 24 : 16}
        paddingTop={logoOverlap + 12}
        paddingBottom={isDesktop ? 20 : 16}
        gap="$3"
        position="relative"
      >
        <YStack
          position="absolute"
          top={-logoOverlap}
          left={isDesktop ? 24 : 16}
          width={logoSize}
          height={logoSize}
          borderRadius={16}
          overflow="hidden"
          borderWidth={3}
          borderColor={ui.surface}
          backgroundColor={ui.surface}
          zIndex={2}
          style={
            Platform.OS === 'web'
              ? { boxShadow: '0 4px 14px rgba(16, 12, 14, 0.12)' }
              : undefined
          }
        >
          {showLogo ? (
            <Image
              src={logoUrl}
              width="100%"
              height="100%"
              objectFit="cover"
              onError={() => setLogoFailed(true)}
              onLoad={() => setLogoLoaded(true)}
            />
          ) : (
            <YStack flex={1} alignItems="center" justifyContent="center" backgroundColor={ui.surfaceMuted}>
              <Avatar name={shopName} size={isDesktop ? '$5' : '$4'} />
            </YStack>
          )}
        </YStack>

        {/* Clear the absolute logo on the first text row (desktop inline / mobile below) */}
        <YStack
          gap="$2"
          width="100%"
          paddingLeft={isDesktop ? logoSize + 16 : 0}
          minHeight={isDesktop ? logoOverlap : undefined}
        >
          <XStack gap="$2" alignItems="center" flexWrap="wrap">
            <Text
              fontWeight="800"
              fontSize={isDesktop ? 28 : 24}
              color={ui.text}
              letterSpacing={-0.5}
              lineHeight={isDesktop ? 34 : 30}
              flexShrink={1}
            >
              {toTitleCase(shopName)}
            </Text>
            {verified ? <VerifiedTick kind="shop" subjectName={shopName} size="md" /> : null}
          </XStack>

          <XStack gap="$2" alignItems="center" flexWrap="wrap" rowGap="$1.5">
            {hasReviews && reviewSummary ? (
              <XStack gap="$1.5" alignItems="center" flexShrink={0}>
                <Text fontSize={14} fontWeight="700" color={ui.danger}>
                  {rating.toFixed(1)}
                </Text>
                <StarRating rating={rating} size={14} />
                <Text fontSize={13} color={ui.link} fontWeight="500">
                  {reviewCount.toLocaleString()} rating{reviewCount === 1 ? '' : 's'}
                </Text>
              </XStack>
            ) : (
              <Text fontSize={13} color={ui.textMuted}>
                No ratings yet
              </Text>
            )}
            <MetaDot />
            <Text fontSize={13} color={ui.textSecondary} fontWeight="500">
              {listingsCount == null
                ? 'Loading products'
                : `${listingsCount}${listingsCount === 1 ? ' product' : ' products'}`}
            </Text>
            {country ? (
              <>
                <MetaDot />
                <XStack gap={4} alignItems="center">
                  <Icons.MapPin size={12} color={ui.textMuted} />
                  <Text fontSize={13} color={ui.textSecondary}>
                    {country}
                  </Text>
                </XStack>
              </>
            ) : null}
          </XStack>

          <SellerTrustStrip
            ui={ui}
            shopId={shopId}
            ownerUserId={ownerUserId}
            shopVerified={verified}
            ownerVerified={ownerVerified}
            ownerBlueVerified={ownerBlueVerified}
            averageRating={reviewSummary?.averageRating}
            totalReviews={reviewSummary?.totalReviews}
          />

          {description ? (
            <Text color={ui.textSecondary} fontSize={14} lineHeight={21} numberOfLines={2}>
              {description}
            </Text>
          ) : null}
        </YStack>

        <XStack gap="$2" flexWrap="wrap" alignItems="center" width="100%">
          <ShopActionButtons shopId={shopId} ownerUserId={ownerUserId} />
          <ShareButton
            variant="outline"
            label="Share"
            sheetTitle="Share shop"
            copyLabel="Copy shop link"
            copyToastMessage="Shop link copied to clipboard."
            payload={{
              url: getShopShareUrl(shopSlug),
              title: shopName,
              text: description ?? undefined,
            }}
          />
          <WhatsAppShareButton
            payload={{
              url: getShopShareUrl(shopSlug),
              title: shopName,
              text: `${shopName} on SHEconomy`,
            }}
          />
          {websiteUrl ? (
            <AppLink href={websiteUrl} external asChild>
              <Button tone="ghost" size="$3" borderRadius={8} icon={<Icons.ExternalLink size={15} />}>
                Website
              </Button>
            </AppLink>
          ) : null}
        </XStack>
      </YStack>
    </YStack>
  )
}

function MetaDot() {
  const ui = useAppUi()
  return (
    <Text fontSize={13} color={ui.textMuted}>
      ·
    </Text>
  )
}

function Crumb({ href, label }: { href: import('one').Href; label: string }) {
  const ui = useAppUi()
  return (
    <AppLink href={href} asChild>
      <Text
        fontSize={13}
        color={ui.link}
        cursor="pointer"
        hoverStyle={{ textDecorationLine: 'underline', color: ui.brand }}
      >
        {label}
      </Text>
    </AppLink>
  )
}
