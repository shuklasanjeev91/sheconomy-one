import { AppLink } from '~/components/navigation/AppLink'
import { Avatar, Button, Icons, Text, XStack, YStack, useMedia } from '~/components/ui'
import { ProfileLink } from '~/community/components/ProfileLink'
import type { ShopAddress, ShopOwnerProfile } from '~/commerce/lib/shop-location'
import { formatShopCountry, formatShopLocation } from '~/commerce/lib/shop-location'
import { getShadowStyle, radius } from '~/config/tokens'
import { communityRoutes } from '~/lib/routes'
import { useAppUi } from '~/lib/theme/useAppUi'

type ShopOwnerPanelProps = {
  owner: ShopOwnerProfile | null
  address: ShopAddress | null
  shopCreatedAt?: string | null
  shopCurrency?: string | null
  /** When true, only render the founder card (no shop stats). */
  compact?: boolean
}

function formatMemberSince(value?: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
}

function ownerDisplayName(owner: ShopOwnerProfile): string {
  return owner.full_name?.trim() || owner.username
}

export function ShopOwnerPanel({
  owner,
  address,
  shopCreatedAt,
  shopCurrency,
  compact = false,
}: ShopOwnerPanelProps) {
  const ui = useAppUi()
  const media = useMedia()
  const isCompactLayout = !media.gtSm
  const location = formatShopLocation(address, owner?.location)
  const country = formatShopCountry(address)
  const memberSince = formatMemberSince(shopCreatedAt)

  const stats = compact
    ? []
    : [
        country ? { icon: Icons.Globe, label: 'Country', value: country } : null,
        location && location !== country
          ? { icon: Icons.MapPin, label: 'Location', value: location }
          : null,
        memberSince ? { icon: Icons.Calendar, label: 'Member since', value: memberSince } : null,
        shopCurrency ? { icon: Icons.IndianRupee, label: 'Currency', value: shopCurrency } : null,
      ].filter((item): item is { icon: typeof Icons.Globe; label: string; value: string } => !!item)

  if (!owner && stats.length === 0) return null

  const profileHref = owner?.username ? communityRoutes.userProfile(owner.username) : null

  const actions = owner ? (
    <XStack
      gap="$2"
      alignItems="center"
      flexWrap="wrap"
      justifyContent={isCompactLayout ? 'flex-start' : 'flex-end'}
      width={isCompactLayout ? '100%' : undefined}
      flexShrink={0}
    >
      {profileHref ? (
        <AppLink href={profileHref} asChild>
          <Button
            size="$3"
            tone="primary"
            borderRadius={999}
            icon={<Icons.User size={14} />}
            flexGrow={isCompactLayout ? 1 : undefined}
          >
            Visit profile
          </Button>
        </AppLink>
      ) : (
        <ProfileLink userId={owner.id} username={owner.username}>
          <Button size="$3" tone="primary" borderRadius={999} icon={<Icons.User size={14} />}>
            Visit profile
          </Button>
        </ProfileLink>
      )}
    </XStack>
  ) : null

  return (
    <YStack
      gap={compact ? '$3' : '$4'}
      padding={compact ? '$3' : '$4.5'}
      borderRadius={radius.card}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={compact ? ui.surfaceMuted : ui.surface}
      width="100%"
      style={compact ? undefined : getShadowStyle('sm')}
    >
      {owner ? (
        <YStack gap="$3" width="100%">
          <XStack
            gap="$3"
            alignItems="center"
            width="100%"
            flexWrap={isCompactLayout ? 'wrap' : 'nowrap'}
          >
            <ProfileLink userId={owner.id} username={owner.username}>
              <Avatar
                name={ownerDisplayName(owner)}
                src={owner.avatar_url ?? undefined}
                size="$4"
                cursor="pointer"
                flexShrink={0}
              />
            </ProfileLink>
            <YStack flex={1} minWidth={0} gap="$0.5">
              <Text fontSize={12} fontWeight="700" color={ui.textMuted} letterSpacing={0.4}>
                FOUNDER
              </Text>
              <ProfileLink userId={owner.id} username={owner.username}>
                <XStack gap="$2" alignItems="center" flexWrap="wrap">
                  <Text
                    fontSize={15}
                    fontWeight="700"
                    color={ui.text}
                    numberOfLines={1}
                    cursor="pointer"
                    hoverStyle={{ textDecorationLine: 'underline' }}
                  >
                    {ownerDisplayName(owner)}
                  </Text>
                  {owner.is_verified ? (
                    <XStack
                      gap={4}
                      alignItems="center"
                      paddingHorizontal={8}
                      paddingVertical={2}
                      borderRadius={999}
                      backgroundColor={ui.badgeSuccessBg}
                    >
                      <Icons.Check size={11} color={ui.badgeSuccessText} />
                      <Text fontSize={10} color={ui.badgeSuccessText} fontWeight="600">
                        Verified
                      </Text>
                    </XStack>
                  ) : null}
                </XStack>
              </ProfileLink>
              <Text fontSize={12} color={ui.textMuted} numberOfLines={1}>
                @{owner.username}
              </Text>
              {owner.headline ? (
                <Text fontSize={12} color={ui.textMuted} numberOfLines={2}>
                  {owner.headline}
                </Text>
              ) : (
                <Text fontSize={12} color={ui.textMuted} numberOfLines={1}>
                  Person behind this shop
                </Text>
              )}
            </YStack>
            {isCompactLayout ? null : actions}
          </XStack>
          {isCompactLayout ? actions : null}
        </YStack>
      ) : null}

      {stats.length ? (
        <YStack>
          {stats.map((stat, index) => (
            <StatRow
              key={stat.label}
              icon={stat.icon}
              label={stat.label}
              value={stat.value}
              isLast={index === stats.length - 1}
            />
          ))}
        </YStack>
      ) : null}
    </YStack>
  )
}

function StatRow({
  icon: Icon,
  label,
  value,
  isLast,
}: {
  icon: typeof Icons.Globe
  label: string
  value: string
  isLast?: boolean
}) {
  const ui = useAppUi()

  return (
    <XStack
      gap="$3"
      alignItems="center"
      paddingVertical="$2.5"
      paddingHorizontal="$1"
      borderBottomWidth={isLast ? 0 : 1}
      borderBottomColor={ui.borderSubtle}
    >
      <XStack
        width={32}
        height={32}
        borderRadius={8}
        alignItems="center"
        justifyContent="center"
        backgroundColor={ui.chip}
      >
        <Icon size={15} color={ui.textMuted} />
      </XStack>
      <YStack flex={1} gap={1}>
        <Text fontSize={11} color={ui.textMuted} textTransform="uppercase" letterSpacing={0.4}>
          {label}
        </Text>
        <Text fontSize={14} color={ui.text} fontWeight="500">
          {value}
        </Text>
      </YStack>
    </XStack>
  )
}
