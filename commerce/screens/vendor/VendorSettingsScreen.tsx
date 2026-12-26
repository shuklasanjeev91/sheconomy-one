import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Platform } from 'react-native'
import { useLocalSearchParams } from 'one'

import {
  Avatar,
  Button,
  Field,
  Icons,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectViewport,
  Spinner,
  Switch,
  Text,
  TextArea,
  XStack,
  YStack,
  useAppToast,
} from '~/components/ui'
import { PageCenter } from '~/components/layout/FullWidthLayout'
import { ImageUploadField, preparePickedImagesForUpload } from '~/components/media/ImageUploadField'
import { getShadowStyle, radius } from '~/config/tokens'
import { useAppLayout } from '~/hooks/useAppLayout'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { useUploadProgress } from '~/hooks/useUploadProgress'
import type { PickedImage } from '~/lib/media/pick-image'
import * as shopService from '~/lib/shop/shop.service'
import {
  loadFormFromShop,
  loadMyShops,
  updateShop,
  updateShopField,
  validateForm,
} from '~/lib/shop/shop.store'
import {
  DEFAULT_SHOP_CURRENCY,
  SHOP_VALIDATION,
  SUPPORTED_CURRENCIES,
  type Shop,
  type ShopFormData,
  type ShopUpdate,
} from '~/lib/shop/shop.type'
import { useShopCategoryOptions } from '~/lib/shop/useShopCategoryOptions'
import { shopToFormData } from '~/lib/shop/shop.utils'
import { validateShopData } from '~/lib/shop/shop.phone-validation'
import { useAppDispatch, useAppSelector } from '~/lib/store/hooks'
import type { AppUiTokens } from '~/lib/theme/app-ui'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useSupabase } from '~/providers/SupabaseProvider'

import {
  SETTINGS_SECTIONS,
  getSettingsSection,
  type SettingsSection,
  type SettingsSectionId,
} from '~/commerce/components/vendor/settings-nav'
import { VendorConnectSettings } from '~/commerce/screens/vendor/VendorConnectSettings'
import { VendorWarehouseSettings } from '~/commerce/screens/vendor/VendorWarehouseSettings'
import { VendorPaymentSettings } from '~/commerce/screens/vendor/VendorPaymentSettings'
import { VendorReturnPolicySettings } from '~/commerce/screens/vendor/VendorReturnPolicySettings'
import { VendorShippingPolicySettings } from '~/commerce/screens/vendor/VendorShippingPolicySettings'
import { VendorVerificationPanel } from '~/commerce/screens/vendor/VendorVerificationPanel'
import { AppLink } from '~/components/navigation/AppLink'
import { appRoutes, vendorRoutes } from '~/lib/routes'
import type { Href } from 'one'

import { toTitleCase } from '~/lib/text-case'
type IconType = (typeof Icons)[keyof typeof Icons]

/** Ordered week (Mon → Sun) with the storage keys used in `shop_hours`. */
const HOURS_DAYS = [
  { key: 'monday', label: 'Monday' },
  { key: 'tuesday', label: 'Tuesday' },
  { key: 'wednesday', label: 'Wednesday' },
  { key: 'thursday', label: 'Thursday' },
  { key: 'friday', label: 'Friday' },
  { key: 'saturday', label: 'Saturday' },
  { key: 'sunday', label: 'Sunday' },
] as const

const DEFAULT_OPEN_HOURS = '09:00-17:00'

/** Resolve a section id from the `?section=` query param, defaulting to the hub. */
function resolveSectionId(raw: string | string[] | undefined): SettingsSectionId {
  const value = Array.isArray(raw) ? raw[0] : raw
  const match = SETTINGS_SECTIONS.find((section) => section.id === value)
  return match?.id ?? 'hub'
}

/** Read the tagline persisted alongside other shop metadata. */
function readTagline(shop: Shop | null): string {
  const metadata = (shop?.shop_metadata as Record<string, unknown> | null) ?? null
  const value = metadata?.tagline
  return typeof value === 'string' ? value : ''
}

// ============================================================================
// Screen
// ============================================================================

export function VendorSettingsScreen() {
  const ui = useAppUi()
  const { isDesktop, safeBottom } = useAppLayout()
  const dispatch = useAppDispatch()

  const shop = useAppSelector((s) => s.shop.currentShop)
  const isLoadingMyShops = useAppSelector((s) => s.shop.isLoadingMyShops)
  const myShopsLoaded = useAppSelector((s) => s.shop.myShopsLoaded)

  const params = useLocalSearchParams<{ section?: string }>()
  const activeId = resolveSectionId(params.section)
  const section = getSettingsSection(activeId)

  useEffect(() => {
    // Always refresh when shops have not been loaded this session, even if a
    // persisted currentShop exists — otherwise stale fields (e.g. currency) stick.
    if (!myShopsLoaded) void dispatch(loadMyShops(undefined))
  }, [dispatch, myShopsLoaded])

  if (!shop && (isLoadingMyShops || !myShopsLoaded)) {
    return (
      <PageCenter>
        <Spinner size="large" />
      </PageCenter>
    )
  }

  if (!shop) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" padding="$6" gap="$2" minHeight={320}>
        <YStack
          width={68}
          height={68}
          borderRadius={999}
          backgroundColor={ui.roseSurface}
          alignItems="center"
          justifyContent="center"
        >
          <Icons.Store size={30} color={ui.brand} />
        </YStack>
        <Text fontSize={16} fontWeight="800" color={ui.text}>
          No shop to configure
        </Text>
        <Text fontSize={13} color={ui.textSecondary} textAlign="center" maxWidth={320}>
          Create your storefront first, then come back to fine-tune its settings.
        </Text>
      </YStack>
    )
  }

  if (section.id === 'hub') {
    return <SettingsHub ui={ui} shop={shop} isDesktop={isDesktop} safeBottom={safeBottom} />
  }

  if (section.id === 'general') {
    return <GeneralSettings ui={ui} shop={shop} isDesktop={isDesktop} safeBottom={safeBottom} />
  }

  // Legacy `?section=gst` deep links land on Verification (Tax & GST lives in KYC).
  if (section.id === 'gst' || section.id === 'verification') {
    const verificationSection = getSettingsSection('verification')
    return (
      <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
        <SectionHeader ui={ui} section={verificationSection} isDesktop={isDesktop} />
        <YStack
          flex={1}
          paddingHorizontal={isDesktop ? '$6' : '$4'}
          paddingBottom={safeBottom + 24}
        >
          <VendorVerificationPanel ui={ui} shopId={shop.id} isDesktop={isDesktop} />
        </YStack>
      </YStack>
    )
  }

  if (section.id === 'connect') {
    return <VendorConnectSettings ui={ui} shop={shop} isDesktop={isDesktop} safeBottom={safeBottom} />
  }

  if (section.id === 'payments') {
    return <VendorPaymentSettings ui={ui} shop={shop} isDesktop={isDesktop} safeBottom={safeBottom} />
  }

  if (section.id === 'shipping') {
    return (
      <VendorShippingPolicySettings
        ui={ui}
        shop={shop}
        isDesktop={isDesktop}
        safeBottom={safeBottom}
      />
    )
  }

  if (section.id === 'warehouse') {
    return (
      <VendorWarehouseSettings
        ui={ui}
        shop={shop}
        isDesktop={isDesktop}
        safeBottom={safeBottom}
      />
    )
  }

  if (section.id === 'returns') {
    return (
      <VendorReturnPolicySettings
        ui={ui}
        shop={shop}
        isDesktop={isDesktop}
        safeBottom={safeBottom}
      />
    )
  }

  if (section.id === 'notifications') {
    return (
      <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
        <SectionHeader ui={ui} section={section} isDesktop={isDesktop} />
        <YStack
          flex={1}
          paddingHorizontal={isDesktop ? '$6' : '$4'}
          paddingBottom={safeBottom + 24}
        >
          <VendorNotificationsPanel shop={shop} ui={ui} />
        </YStack>
      </YStack>
    )
  }

  if (section.id === 'security') {
    return (
      <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
        <SectionHeader ui={ui} section={section} isDesktop={isDesktop} />
        <YStack
          flex={1}
          gap="$4"
          paddingHorizontal={isDesktop ? '$6' : '$4'}
          paddingBottom={safeBottom + 24}
        >
          <FounderAccessPanel shop={shop} ui={ui} />
          <VendorTeamRolesPanel shop={shop} ui={ui} />
          <MyShopInvitesPanel ui={ui} />
        </YStack>
      </YStack>
    )
  }

  return (
    <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
      <SectionHeader ui={ui} section={section} isDesktop={isDesktop} />
      <ComingSoonSection ui={ui} section={section} isDesktop={isDesktop} />
    </YStack>
  )
}

// ============================================================================
// Settings hub
// ============================================================================

const HUB_GROUPS: {
  title: string
  blurb: string
  sectionIds: SettingsSectionId[]
}[] = [
  {
    title: 'Shop profile',
    blurb: 'How your storefront looks and how buyers reach you.',
    sectionIds: ['general', 'connect'],
  },
  {
    title: 'Money & verification',
    blurb: 'KYC, Tax & GST, then payouts after approval.',
    sectionIds: ['verification', 'payments'],
  },
  {
    title: 'Fulfillment',
    blurb: 'Ship-from warehouse, then buyer shipping rates and returns.',
    sectionIds: ['warehouse', 'shipping', 'returns'],
  },
  {
    title: 'Team',
    blurb: 'Alerts and who can manage this shop.',
    sectionIds: ['notifications', 'security'],
  },
]

function SettingsHub({
  ui,
  shop,
  isDesktop,
  safeBottom,
}: {
  ui: AppUiTokens
  shop: Shop
  isDesktop: boolean
  safeBottom: number
}) {
  const section = getSettingsSection('hub')
  const verified = Boolean(shop.verified)

  return (
    <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
      <SectionHeader ui={ui} section={section} isDesktop={isDesktop} />
      <YStack
        gap="$4"
        paddingHorizontal={isDesktop ? '$6' : '$4'}
        paddingBottom={safeBottom + 24}
        maxWidth="100%"
      >
        <YStack
          gap="$2"
          padding={isDesktop ? '$4' : '$3.5'}
          borderRadius={radius.card}
          borderWidth={1}
          borderColor={verified ? '#86EFAC' : '#FCD34D'}
          backgroundColor={verified ? '#F0FDF4' : '#FFFBEB'}
        >
          <XStack alignItems="center" gap="$2">
            {verified ? (
              <Icons.BadgeCheck size={20} color="#16A34A" />
            ) : (
              <Icons.ShieldCheck size={20} color="#CA8A04" />
            )}
            <Text fontSize={15} fontWeight="800" color={ui.text}>
              Verification: {verified ? 'Verified' : 'Action needed'}
            </Text>
          </XStack>
          <Text fontSize={13} color={ui.textSecondary} lineHeight={19}>
            {verified
              ? 'Payout KYC is complete. Settlements can release after delivery.'
              : 'Upload KYC documents under Verification. After admin approval, PayU creates your payout account automatically.'}
          </Text>
          <AppLink href={vendorRoutes.settingsSection('verification') as Href} asChild>
            <Button size="$3" tone="primary" borderRadius={999} alignSelf="flex-start">
              {verified ? 'View verification' : 'Start verification'}
            </Button>
          </AppLink>
        </YStack>

        {HUB_GROUPS.map((group) => (
          <YStack key={group.title} gap="$2.5">
            <YStack gap="$0.5">
              <Text fontSize={16} fontWeight="800" color={ui.text}>
                {group.title}
              </Text>
              <Text fontSize={13} color={ui.textSecondary}>
                {group.blurb}
              </Text>
            </YStack>
            <XStack gap="$3" flexWrap="wrap">
              {group.sectionIds.map((id) => {
                const item = getSettingsSection(id)
                const Icon = item.icon
                return (
                  <AppLink key={id} href={vendorRoutes.settingsSection(id) as Href} asChild>
                    <YStack
                      width={isDesktop ? 260 : '100%'}
                      gap="$2"
                      padding="$4"
                      borderRadius={radius.card}
                      borderWidth={1}
                      borderColor={ui.borderSubtle}
                      backgroundColor={ui.surface}
                      cursor="pointer"
                      hoverStyle={{ borderColor: ui.brand, backgroundColor: ui.roseSurface }}
                      pressStyle={{ opacity: 0.92 }}
                      style={getShadowStyle('sm')}
                    >
                      <XStack alignItems="center" gap="$2">
                        <YStack
                          width={36}
                          height={36}
                          borderRadius={999}
                          backgroundColor={ui.roseSurface}
                          alignItems="center"
                          justifyContent="center"
                        >
                          <Icon size={18} color={ui.brand} />
                        </YStack>
                        <Text fontSize={14} fontWeight="800" color={ui.text} flex={1}>
                          {item.label}
                        </Text>
                        <Icons.ChevronRight size={16} color={ui.textMuted} />
                      </XStack>
                      <Text fontSize={12} color={ui.textSecondary} lineHeight={17}>
                        {item.description}
                      </Text>
                    </YStack>
                  </AppLink>
                )
              })}
            </XStack>
          </YStack>
        ))}
      </YStack>
    </YStack>
  )
}


// ============================================================================
// Notifications
// ============================================================================

type VendorNotifPrefs = {
  order_email: boolean
  low_stock_email: boolean
  marketing_insights: boolean
  customer_messages: boolean
}

function readVendorNotifPrefs(shop: Shop): VendorNotifPrefs {
  const metadata = (shop.shop_metadata as Record<string, unknown> | null) ?? {}
  const raw = (metadata.vendor_notifications as Record<string, unknown> | null) ?? {}
  return {
    order_email: raw.order_email !== false,
    low_stock_email: raw.low_stock_email !== false,
    marketing_insights: Boolean(raw.marketing_insights),
    customer_messages: raw.customer_messages !== false,
  }
}

function VendorNotificationsPanel({ shop, ui }: { shop: Shop; ui: AppUiTokens }) {
  const dispatch = useAppDispatch()
  const toast = useAppToast()
  const [prefs, setPrefs] = useState(() => readVendorNotifPrefs(shop))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setPrefs(readVendorNotifPrefs(shop))
  }, [shop])

  async function save(next: VendorNotifPrefs) {
    setPrefs(next)
    setSaving(true)
    const metadata = {
      ...((shop.shop_metadata as Record<string, unknown> | null) ?? {}),
      vendor_notifications: next,
    }
    try {
      await dispatch(
        updateShop({
          shopId: shop.id,
          updates: { shop_metadata: metadata as ShopUpdate['shop_metadata'] },
        }),
      ).unwrap()
      toast.show('Notification preferences saved', { tone: 'success' })
    } catch (error) {
      toast.show('Could not save preferences', {
        tone: 'danger',
        message: toUserFacingError(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  const rows: Array<{ key: keyof VendorNotifPrefs; label: string; hint: string }> = [
    { key: 'order_email', label: 'Order updates', hint: 'Email when orders need packing or ship.' },
    { key: 'low_stock_email', label: 'Low stock alerts', hint: 'Warn when inventory runs low.' },
    { key: 'customer_messages', label: 'Customer messages', hint: 'Notify on new shop questions.' },
    { key: 'marketing_insights', label: 'Marketing insights', hint: 'Weekly tips and performance digests.' },
  ]

  return (
    <YStack gap="$3" width="100%" maxWidth="100%">
      {rows.map((row) => (
        <XStack
          key={row.key}
          alignItems="center"
          justifyContent="space-between"
          gap="$3"
          padding="$3.5"
          borderRadius={radius.card}
          borderWidth={1}
          borderColor={ui.borderSubtle}
          backgroundColor={ui.surface}
        >
          <YStack flex={1} minWidth={0} gap={2}>
            <Text fontSize={14} fontWeight="700" color={ui.text}>
              {row.label}
            </Text>
            <Text fontSize={12} color={ui.textMuted}>
              {row.hint}
            </Text>
          </YStack>
          <Switch
            checked={prefs[row.key]}
            disabled={saving}
            onCheckedChange={(checked) => void save({ ...prefs, [row.key]: checked })}
          />
        </XStack>
      ))}
    </YStack>
  )
}

function FounderAccessPanel({ shop, ui }: { shop: Shop; ui: AppUiTokens }) {
  const { user } = useSupabase()
  const isFounder = Boolean(user?.id && shop.user_id === user.id)

  const cards = [
    {
      key: 'profile',
      title: isFounder ? 'Your founder profile' : 'Your profile',
      body: isFounder
        ? 'Personal name, photo, and community identity — separate from the shop.'
        : 'Your personal account profile on SHEconomy.',
      href: appRoutes.profile as Href,
      icon: Icons.User,
      cta: 'Manage profile',
    },
    {
      key: 'shop',
      title: 'Shop profile',
      body: `Storefront “${shop.shop_name}” — name, legal business name, hours, and branding.`,
      href: vendorRoutes.settingsSection('general') as Href,
      icon: Icons.Store,
      cta: 'Edit shop',
    },
    {
      key: 'security',
      title: 'Account security',
      body: 'Sign-in, recovery, and password for your personal account.',
      href: appRoutes.settingsSection('security') as Href,
      icon: Icons.ShieldCheck,
      cta: 'Open security',
    },
  ] as const

  return (
    <YStack gap="$3" width="100%" maxWidth="100%">
      <YStack gap="$1">
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          {isFounder ? 'Founder controls' : 'Shop access'}
        </Text>
        <Text fontSize={13} color={ui.textMuted}>
          {isFounder
            ? 'You own this shop. Manage your person profile, the shop profile, or invite your team.'
            : 'You help run this shop. Your personal profile stays yours; shop settings are below.'}
        </Text>
      </YStack>
      {cards.map((card) => (
        <XStack
          key={card.key}
          gap="$3"
          alignItems="center"
          padding="$3.5"
          borderRadius={radius.card}
          borderWidth={1}
          borderColor={ui.borderSubtle}
          backgroundColor={ui.surface}
        >
          <YStack
            width={40}
            height={40}
            borderRadius={12}
            alignItems="center"
            justifyContent="center"
            backgroundColor={ui.surfaceMuted}
          >
            <card.icon size={18} color={ui.brand} />
          </YStack>
          <YStack flex={1} minWidth={0} gap="$0.5">
            <Text fontSize={14} fontWeight="700" color={ui.text}>
              {card.title}
            </Text>
            <Text fontSize={12} color={ui.textMuted}>
              {card.body}
            </Text>
          </YStack>
          <AppLink href={card.href} asChild>
            <Button size="$3" tone="outline" borderRadius={999}>
              {card.cta}
            </Button>
          </AppLink>
        </XStack>
      ))}
    </YStack>
  )
}

function VendorTeamRolesPanel({ shop, ui }: { shop: Shop; ui: AppUiTokens }) {
  const toast = useAppToast()
  const { user } = useSupabase()
  const [members, setMembers] = useState<import('~/lib/shop/shop-team').ShopTeamMember[]>([])
  const [myRole, setMyRole] = useState<import('~/lib/shop/shop-team').ShopTeamRole | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'manager' | 'staff'>('staff')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const canInvite = myRole === 'owner' || myRole === 'manager'

  async function refresh() {
    setLoading(true)
    try {
      const [{ listShopMembers, fetchUserShopRole }, roleResult] = await Promise.all([
        import('~/lib/shop/shop-team'),
        import('~/lib/shop/shop-team').then((mod) => mod.fetchUserShopRole(shop.id, user?.id)),
      ])
      setMyRole(roleResult ?? (shop.user_id === user?.id ? 'owner' : null))
      const { data, error } = await listShopMembers(shop.id)
      if (error) {
        toast.show('Could not load team', { tone: 'danger', message: error })
        setMembers([])
      } else {
        setMembers(data)
      }
    } catch {
      toast.show('Could not load team', { tone: 'danger' })
      setMembers([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when shop changes
  }, [shop.id, user?.id])

  async function invite() {
    const nextEmail = email.trim().toLowerCase()
    if (!nextEmail || !nextEmail.includes('@')) {
      toast.show('Enter a valid email', { tone: 'danger' })
      return
    }
    setSaving(true)
    const { inviteShopMember } = await import('~/lib/shop/shop-team')
    const { error } = await inviteShopMember({
      shopId: shop.id,
      email: nextEmail,
      role,
    })
    setSaving(false)
    if (error) {
      toast.show('Invite failed', { tone: 'danger', message: error })
      return
    }
    toast.show('Teammate invited', { tone: 'success' })
    setEmail('')
    setRole('staff')
    await refresh()
  }

  async function removeMember(memberId: string) {
    setSaving(true)
    const { removeShopMember } = await import('~/lib/shop/shop-team')
    const { error } = await removeShopMember(memberId)
    setSaving(false)
    if (error) {
      toast.show('Could not remove member', { tone: 'danger', message: error })
      return
    }
    toast.show('Removed from shop team', { tone: 'success' })
    await refresh()
  }

  async function changeRole(memberId: string, nextRole: 'manager' | 'staff') {
    setSaving(true)
    const { updateShopMemberRole } = await import('~/lib/shop/shop-team')
    const { error } = await updateShopMemberRole(memberId, nextRole)
    setSaving(false)
    if (error) {
      toast.show('Could not update role', { tone: 'danger', message: error })
      return
    }
    toast.show('Role updated', { tone: 'success' })
    await refresh()
  }

  const inviteRoles =
    myRole === 'owner' ? (['manager', 'staff'] as const) : (['staff'] as const)

  return (
    <YStack
      gap="$3"
      width="100%"
      maxWidth="100%"
      padding="$4"
      borderRadius={radius.card}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surface}
    >
      <YStack gap="$1">
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          Shop team
        </Text>
        <Text fontSize={13} color={ui.textMuted}>
          Give someone on your team access to manage this shop account. Founder stays the owner;
          managers can run the storefront; staff can help with listings and orders.
        </Text>
      </YStack>

      {canInvite ? (
        <XStack gap="$2" flexWrap="wrap" alignItems="center">
          <Input
            flex={1}
            minWidth={180}
            value={email}
            onChangeText={setEmail}
            placeholder="teammate@email.com"
            autoCapitalize="none"
          />
          <Select value={role} onValueChange={(value) => setRole(value as 'manager' | 'staff')}>
            <SelectTrigger width={130}>
              <Select.Value placeholder="Role" />
            </SelectTrigger>
            <SelectContent>
              <SelectViewport>
                {inviteRoles.map((value) => (
                  <SelectItem key={value} value={value} index={0}>
                    {value}
                  </SelectItem>
                ))}
              </SelectViewport>
            </SelectContent>
          </Select>
          <Button size="$3" disabled={saving || loading} onPress={() => void invite()}>
            {saving ? <Spinner size="small" /> : <Text>Invite</Text>}
          </Button>
        </XStack>
      ) : (
        <Text fontSize={13} color={ui.textMuted}>
          Only the founder or a manager can invite teammates.
        </Text>
      )}

      {loading ? (
        <Spinner size="small" color={ui.brand} />
      ) : members.length === 0 ? (
        <Text fontSize={13} color={ui.textMuted}>
          No teammates yet.
        </Text>
      ) : (
        members.map((member) => {
          const label =
            member.full_name?.trim() ||
            member.username ||
            member.invite_email ||
            'Teammate'
          const isFounderRow = member.role === 'owner'
          return (
            <XStack
              key={member.id}
              alignItems="center"
              justifyContent="space-between"
              gap="$2"
              paddingVertical="$2"
              borderTopWidth={1}
              borderColor={ui.borderSubtle}
            >
              <XStack gap="$2.5" alignItems="center" flex={1} minWidth={0}>
                <Avatar
                  size="$3"
                  name={label}
                  src={member.avatar_url ?? undefined}
                />
                <YStack flex={1} minWidth={0}>
                  <Text fontSize={14} fontWeight="600" color={ui.text} numberOfLines={1}>
                    {label}
                  </Text>
                  <Text fontSize={12} color={ui.textMuted}>
                    {isFounderRow ? 'Founder' : member.role}
                    {member.status === 'invited' ? ' · pending invite' : ' · active'}
                    {member.invite_email ? ` · ${member.invite_email}` : ''}
                  </Text>
                </YStack>
              </XStack>
              {!isFounderRow && canInvite ? (
                <XStack gap="$1" alignItems="center">
                  {myRole === 'owner' && member.status === 'active' ? (
                    <Select
                      value={member.role === 'manager' ? 'manager' : 'staff'}
                      onValueChange={(value) =>
                        void changeRole(member.id, value as 'manager' | 'staff')
                      }
                    >
                      <SelectTrigger width={110} disabled={saving}>
                        <Select.Value />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectViewport>
                          <SelectItem value="manager" index={0}>
                            manager
                          </SelectItem>
                          <SelectItem value="staff" index={1}>
                            staff
                          </SelectItem>
                        </SelectViewport>
                      </SelectContent>
                    </Select>
                  ) : null}
                  <Button
                    size="$2"
                    chromeless
                    disabled={saving}
                    onPress={() => void removeMember(member.id)}
                  >
                    <Text color={ui.danger}>Remove</Text>
                  </Button>
                </XStack>
              ) : null}
            </XStack>
          )
        })
      )}
    </YStack>
  )
}

function MyShopInvitesPanel({ ui }: { ui: AppUiTokens }) {
  const toast = useAppToast()
  const dispatch = useAppDispatch()
  const [invites, setInvites] = useState<import('~/lib/shop/shop-team').ShopTeamInvite[]>([])
  const [loading, setLoading] = useState(true)
  const [acceptingId, setAcceptingId] = useState<string | null>(null)

  async function refresh() {
    setLoading(true)
    try {
      const { listMyShopInvites } = await import('~/lib/shop/shop-team')
      const { data, error } = await listMyShopInvites()
      if (error) {
        setInvites([])
      } else {
        setInvites(data)
      }
    } catch {
      setInvites([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  async function accept(inviteId: string) {
    setAcceptingId(inviteId)
    const { acceptShopInvite } = await import('~/lib/shop/shop-team')
    const { error } = await acceptShopInvite({ memberId: inviteId })
    setAcceptingId(null)
    if (error) {
      toast.show('Could not accept invite', { tone: 'danger', message: error })
      return
    }
    toast.show('You joined the shop team', { tone: 'success' })
    void dispatch(loadMyShops(undefined))
    await refresh()
  }

  if (loading || invites.length === 0) return null

  return (
    <YStack
      gap="$3"
      width="100%"
      maxWidth="100%"
      padding="$4"
      borderRadius={radius.card}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surface}
    >
      <Text fontSize={16} fontWeight="700" color={ui.text}>
        Pending shop invites
      </Text>
      {invites.map((invite) => (
        <XStack
          key={invite.id}
          alignItems="center"
          justifyContent="space-between"
          gap="$2"
          paddingVertical="$2"
          borderTopWidth={1}
          borderColor={ui.borderSubtle}
        >
          <YStack flex={1} minWidth={0}>
            <Text fontSize={14} fontWeight="600" color={ui.text} numberOfLines={1}>
              {toTitleCase(invite.shop_name)}
            </Text>
            <Text fontSize={12} color={ui.textMuted}>
              Role: {invite.role} · invited{' '}
              {new Date(invite.invited_at).toLocaleDateString()}
            </Text>
          </YStack>
          <Button
            size="$3"
            disabled={acceptingId === invite.id}
            onPress={() => void accept(invite.id)}
          >
            {acceptingId === invite.id ? <Spinner size="small" /> : <Text>Accept</Text>}
          </Button>
        </XStack>
      ))}
    </YStack>
  )
}

// ============================================================================
// Section header
// ============================================================================

function SectionHeader({
  ui,
  section,
  isDesktop,
}: {
  ui: AppUiTokens
  section: SettingsSection
  isDesktop: boolean
}) {
  return (
    <YStack
      gap="$1"
      paddingHorizontal={isDesktop ? '$6' : '$4'}
      paddingTop={isDesktop ? '$6' : '$4'}
      paddingBottom="$2"
    >
      <Text fontSize={isDesktop ? 26 : 22} fontWeight="800" color={ui.text} letterSpacing={-0.5}>
        {section.label}
      </Text>
      <Text fontSize={14} color={ui.textSecondary} maxWidth={620}>
        {section.description}
      </Text>
    </YStack>
  )
}

// ============================================================================
// General settings form
// ============================================================================

type GeneralSettingsProps = {
  ui: AppUiTokens
  shop: Shop
  isDesktop: boolean
  safeBottom: number
}

function GeneralSettings({ ui, shop, isDesktop, safeBottom }: GeneralSettingsProps) {
  const dispatch = useAppDispatch()
  const toast = useAppToast()
  const { user } = useSupabase()

  const form = useAppSelector((s) => s.shop.formData)
  const validation = useAppSelector((s) => s.shop.validation)
  const isUpdating = useAppSelector((s) => s.shop.isUpdating)

  const [tagline, setTagline] = useState(() => readTagline(shop))
  const [logoImages, setLogoImages] = useState<PickedImage[]>([])
  const { progress: uploadProgress, track: trackUpload, reset: resetUpload } = useUploadProgress()
  const [editingHours, setEditingHours] = useState(
    () => Object.keys((shop.shop_hours as Record<string, string> | null) ?? {}).length > 0,
  )
  // Track when form has been seeded from this shop so we don't flash the empty-form
  // INR default before loadFormFromShop runs (formData is not persisted).
  const shopSeedKey = `${shop.id}:${shop.shop_currency ?? ''}`
  const [hydratedSeedKey, setHydratedSeedKey] = useState<string | null>(null)

  useEffect(() => {
    dispatch(loadFormFromShop(shopToFormData(shop)))
    setHydratedSeedKey(shopSeedKey)
    setTagline(readTagline(shop))
    setLogoImages([])
    setEditingHours(Object.keys((shop.shop_hours as Record<string, string> | null) ?? {}).length > 0)
    // shopSeedKey captures id + currency; re-seed when either changes from the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid wiping edits on unrelated shop reference updates
  }, [dispatch, shopSeedKey])

  const errors = validation.errors
  const categories = form.shop_categories ?? []
  const [customCategory, setCustomCategory] = useState('')
  const [addingCategory, setAddingCategory] = useState(false)
  const { categories: fetchedCategories, loading: categoriesLoading } = useShopCategoryOptions()
  const categoryOptions = useMemo(
    () => Array.from(new Set<string>([...categories, ...fetchedCategories])),
    [categories, fetchedCategories],
  )
  const hours = form.shop_hours ?? {}
  const hasHours = Object.keys(hours).length > 0
  const currency =
    hydratedSeedKey === shopSeedKey
      ? form.shop_currency || shop.shop_currency || DEFAULT_SHOP_CURRENCY
      : shop.shop_currency || DEFAULT_SHOP_CURRENCY
  const logoPreview = logoImages[0]?.uri ?? shop.logo_url ?? undefined

  function setField<K extends keyof ShopFormData>(field: K, value: ShopFormData[K]) {
    dispatch(updateShopField({ field, value }))
  }

  function toggleCategory(category: string) {
    if (categories.includes(category)) {
      setField('shop_categories', categories.filter((item) => item !== category))
      return
    }
    if (categories.length >= SHOP_VALIDATION.CATEGORIES.MAX_SELECTED) {
      toast.show('Category limit reached', {
        tone: 'info',
        message: `You can select up to ${SHOP_VALIDATION.CATEGORIES.MAX_SELECTED} categories.`,
      })
      return
    }
    setField('shop_categories', [...categories, category])
  }

  function addCustomCategory() {
    const next = customCategory.trim()
    if (!next) return
    if (categories.some((item) => item.toLowerCase() === next.toLowerCase())) {
      toast.show('Category already selected', { tone: 'info' })
      return
    }
    if (categories.length >= SHOP_VALIDATION.CATEGORIES.MAX_SELECTED) {
      toast.show('Category limit reached', {
        tone: 'info',
        message: `You can select up to ${SHOP_VALIDATION.CATEGORIES.MAX_SELECTED} categories.`,
      })
      return
    }
    setField('shop_categories', [...categories, next])
    setCustomCategory('')
    setAddingCategory(false)
  }

  function setDayOpen(dayKey: string, open: boolean) {
    const next = { ...hours }
    if (open) next[dayKey] = next[dayKey] && next[dayKey] !== 'Closed' ? next[dayKey] : DEFAULT_OPEN_HOURS
    else delete next[dayKey]
    setField('shop_hours', next)
  }

  function setDayHours(dayKey: string, value: string) {
    setField('shop_hours', { ...hours, [dayKey]: value })
  }

  async function handleSave() {
    const result = validateShopData(form)
    dispatch(validateForm(result))
    if (!result.isValid) {
      toast.show('Please fix the highlighted fields', {
        tone: 'danger',
        message: Object.values(result.errors)[0],
      })
      return
    }

    if (logoImages.length > 0) {
      if (!user?.id) {
        toast.show('Please sign in again', { tone: 'danger' })
        return
      }
      try {
        const [file] = await preparePickedImagesForUpload(logoImages.slice(0, 1))
        trackUpload(1)
        const response = await shopService.uploadShopLogo(user.id, shop.id, file, {
          onProgress: trackUpload,
        })
        if (!response.success) {
          throw new Error(response.error ?? 'Logo upload failed')
        }
        resetUpload()
        setLogoImages([])
      } catch (error) {
        resetUpload()
        toast.show('Logo upload failed', {
          tone: 'danger',
          message: toUserFacingError(error, 'Please try again.'),
        })
        return
      }
    }

    const metadata = {
      ...((shop.shop_metadata as Record<string, unknown> | null) ?? {}),
      tagline: tagline.trim() || null,
    }

    const updates: ShopUpdate = {
      shop_name: form.shop_name.trim(),
      shop_description: form.shop_description.trim() || null,
      shop_currency: currency,
      shop_categories: form.shop_categories,
      shop_hours: form.shop_hours as ShopUpdate['shop_hours'],
      shop_metadata: metadata as ShopUpdate['shop_metadata'],
    }

    try {
      await dispatch(updateShop({ shopId: shop.id, updates })).unwrap()
      toast.show('Changes saved', { tone: 'success', message: 'Your shop settings are up to date.' })
    } catch (error) {
      toast.show('Could not save changes', {
        tone: 'danger',
        message: toUserFacingError(error, 'Please try again.'),
      })
    }
  }

  return (
    <YStack flex={1} minHeight={0} width="100%" maxWidth="100%">
      <YStack
        gap="$4"
        paddingHorizontal={isDesktop ? '$6' : '$4'}
        paddingTop={isDesktop ? '$6' : '$4'}
        paddingBottom="$5"
      >
        <YStack gap="$1">
          <Text fontSize={isDesktop ? 26 : 22} fontWeight="800" color={ui.text} letterSpacing={-0.5}>
            Shop profile
          </Text>
          <Text fontSize={14} color={ui.textSecondary} maxWidth={620}>
            Name, logo, hours, categories, and storefront currency.
          </Text>
        </YStack>

        {/* Shop Identity */}
        <Card ui={ui}>
          <SectionTitle ui={ui} icon={Icons.Store} title="Shop Identity" />
          <YStack {...(isDesktop ? { flexDirection: 'row' } : {})} gap="$4" alignItems="flex-start">
            <YStack alignItems="center" gap="$2" width={isDesktop ? 200 : '100%'}>
              <Avatar size="$8" src={logoPreview} name={form.shop_name || shop.shop_name} />
              <ImageUploadField
                label=""
                value={logoImages}
                onChange={setLogoImages}
                aspect="square"
                disabled={isUpdating || (uploadProgress != null && uploadProgress > 0)}
                hint="Square images work best."
                uploadProgress={uploadProgress}
                uploadLabel="Uploading logo…"
              />
            </YStack>
            <YStack flex={1} minWidth={0} gap="$3.5" width={isDesktop ? undefined : '100%'}>
              <Field label="Shop Name" required error={errors.shop_name}>
                <Input
                  value={form.shop_name}
                  onChangeText={(value) => setField('shop_name', value)}
                  placeholder="Your shop name"
                />
              </Field>
              <Field label="Tagline">
                <Input value={tagline} onChangeText={setTagline} placeholder="The art of fine living" />
              </Field>
              <Field label="Description" error={errors.shop_description}>
                <TextArea
                  value={form.shop_description}
                  onChangeText={(value) => setField('shop_description', value)}
                  minHeight={110}
                  placeholder="Tell customers about your shop…"
                />
              </Field>
            </YStack>
          </YStack>
        </Card>

        {/* Shop Hours */}
        <Card ui={ui}>
          <XStack alignItems="center" justifyContent="space-between" gap="$2">
            <SectionTitle ui={ui} icon={Icons.Clock} title="Shop Hours" noMargin />
            <Button
              tone="outline"
              size="$2"
              borderRadius={999}
              icon={<Icons.Pencil size={14} />}
              onPress={() => setEditingHours((value) => !value)}
            >
              {editingHours ? 'Done' : hasHours ? 'Edit Hours' : 'Set Hours'}
            </Button>
          </XStack>

          {editingHours ? (
            <YStack gap="$2" marginTop="$1">
              {HOURS_DAYS.map((day) => {
                const value = hours[day.key]
                const isOpen = Boolean(value) && value !== 'Closed'
                return (
                  <XStack key={day.key} alignItems="center" gap="$3" minHeight={40}>
                    <XStack alignItems="center" gap="$2.5" width={140} minWidth={140}>
                      <Switch
                        checked={isOpen}
                        onCheckedChange={(checked) => setDayOpen(day.key, checked)}
                      />
                      <Text fontSize={13} fontWeight="600" color={ui.text}>
                        {day.label}
                      </Text>
                    </XStack>
                    {isOpen ? (
                      <Input
                        flex={1}
                        value={value}
                        onChangeText={(text) => setDayHours(day.key, text)}
                        placeholder={DEFAULT_OPEN_HOURS}
                        autoCapitalize="none"
                      />
                    ) : (
                      <Text flex={1} fontSize={13} color={ui.textMuted} fontWeight="600">
                        Closed
                      </Text>
                    )}
                  </XStack>
                )
              })}
              <Text fontSize={11.5} color={ui.textMuted} fontStyle="italic">
                Use a 24-hour range like {DEFAULT_OPEN_HOURS}. Toggle a day off to mark it closed.
              </Text>
            </YStack>
          ) : hasHours ? (
            <YStack gap="$1.5" marginTop="$1">
              {HOURS_DAYS.map((day) => {
                const value = hours[day.key]
                const isOpen = Boolean(value) && value !== 'Closed'
                return (
                  <XStack key={day.key} justifyContent="space-between" alignItems="center">
                    <Text fontSize={13} color={ui.textSecondary} fontWeight="600">
                      {day.label}
                    </Text>
                    <Text fontSize={13} color={isOpen ? ui.text : ui.textMuted} fontWeight="600">
                      {isOpen ? value : 'Closed'}
                    </Text>
                  </XStack>
                )
              })}
            </YStack>
          ) : (
            <XStack
              alignItems="center"
              justifyContent="space-between"
              gap="$2"
              padding="$3"
              borderRadius={radius.chip}
              backgroundColor={ui.surfaceMuted}
            >
              <XStack alignItems="center" gap="$2" flex={1} minWidth={0}>
                <Icons.Info size={15} color={ui.textMuted} />
                <Text fontSize={13} color={ui.textSecondary} fontWeight="600">
                  No Hours Set
                </Text>
              </XStack>
              <Text fontSize={10} fontWeight="700" color={ui.textMuted} letterSpacing={0.4}>
                DEFAULT: ALWAYS OPEN
              </Text>
            </XStack>
          )}
        </Card>

        {/* Categories */}
        <Card ui={ui}>
          <SectionTitle ui={ui} icon={Icons.Tags} title="Categories" />
          {categoriesLoading ? (
            <XStack alignItems="center" gap="$2">
              <Spinner size="small" color={ui.brand} />
              <Text fontSize={13} color={ui.textMuted}>
                Loading categories…
              </Text>
            </XStack>
          ) : null}
          <XStack gap="$2" flexWrap="wrap">
            {categoryOptions.map((category) => {
              const active = categories.includes(category)
              return (
                <XStack
                  key={category}
                  alignItems="center"
                  gap="$1.5"
                  paddingHorizontal="$3"
                  paddingVertical="$2"
                  borderRadius={999}
                  borderWidth={1}
                  cursor="pointer"
                  animation="quick"
                  borderColor={active ? ui.brand : ui.borderSubtle}
                  backgroundColor={active ? ui.brand : ui.surfaceMuted}
                  pressStyle={{ opacity: 0.85 }}
                  onPress={() => toggleCategory(category)}
                >
                  <Text fontSize={12.5} fontWeight="700" color={active ? ui.onBrand : ui.text}>
                    {category}
                  </Text>
                  {active ? <Icons.Check size={13} color={ui.onBrand} /> : null}
                </XStack>
              )
            })}
            {addingCategory ? (
              <XStack alignItems="center" gap="$2" flexBasis="100%" width="100%">
                <Input
                  flex={1}
                  value={customCategory}
                  onChangeText={setCustomCategory}
                  placeholder="Custom category name"
                  autoFocus
                />
                <Button size="$2" onPress={addCustomCategory}>
                  <Text>Add</Text>
                </Button>
                <Button
                  size="$2"
                  chromeless
                  onPress={() => {
                    setAddingCategory(false)
                    setCustomCategory('')
                  }}
                >
                  <Text>Cancel</Text>
                </Button>
              </XStack>
            ) : (
              <XStack
                alignItems="center"
                gap="$1.5"
                paddingHorizontal="$3"
                paddingVertical="$2"
                borderRadius={999}
                borderWidth={1}
                borderStyle="dashed"
                cursor="pointer"
                borderColor={ui.borderSubtle}
                backgroundColor="transparent"
                pressStyle={{ opacity: 0.7 }}
                onPress={() => setAddingCategory(true)}
              >
                <Icons.Plus size={13} color={ui.textSecondary} />
                <Text fontSize={12.5} fontWeight="700" color={ui.textSecondary}>
                  Add New
                </Text>
              </XStack>
            )}
          </XStack>
        </Card>

        {/* Shop Currency */}
        <Card ui={ui}>
          <SectionTitle ui={ui} icon={Icons.DollarSign} title="Shop Currency" />
          <Select
            key={`shop-currency-${shop.id}-${currency}`}
            value={currency}
            onValueChange={(value) => setField('shop_currency', value)}
          >
            <SelectTrigger width="100%" iconAfter={<Icons.ChevronDown size={16} color={ui.textMuted} />}>
              <Select.Value placeholder="Select a currency" />
            </SelectTrigger>
            <SelectContent zIndex={300000}>
              <SelectViewport>
                {SUPPORTED_CURRENCIES.map((option, index) => (
                  <SelectItem key={option.code} index={index} value={option.code}>
                    <Select.ItemText>
                      {option.name} ({option.code})
                    </Select.ItemText>
                  </SelectItem>
                ))}
              </SelectViewport>
            </SelectContent>
          </Select>
          <Text fontSize={11.5} color={ui.textMuted} fontStyle="italic">
            Note: Changing your currency will affect all product pricing and history.
          </Text>
        </Card>
      </YStack>

      {/* Sticky bottom action bar */}
      <XStack
        style={Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0 } as const) : undefined}
        alignItems="center"
        justifyContent={isDesktop ? 'space-between' : 'stretch'}
        gap="$3"
        flexWrap="wrap"
        paddingHorizontal={isDesktop ? '$6' : '$4'}
        paddingTop="$3"
        paddingBottom={16 + (Platform.OS !== 'web' ? safeBottom : 0)}
        borderTopWidth={1}
        borderTopColor={ui.borderSubtle}
        backgroundColor={ui.surface}
        zIndex={20}
      >
        {isDesktop ? (
          <Text fontSize={12} color={ui.textMuted}>
            Changes apply across your storefront instantly.
          </Text>
        ) : null}
        <Button
          tone="primary"
          size="$4"
          borderRadius={999}
          flex={isDesktop ? undefined : 1}
          disabled={isUpdating}
          onPress={() => void handleSave()}
          icon={isUpdating ? <Spinner size="small" color="white" /> : <Icons.Check size={16} />}
        >
          {isUpdating ? 'Saving…' : 'Save Changes'}
        </Button>
      </XStack>
    </YStack>
  )
}

// ============================================================================
// Coming soon placeholder
// ============================================================================

function ComingSoonSection({
  ui,
  section,
  isDesktop,
}: {
  ui: AppUiTokens
  section: SettingsSection
  isDesktop: boolean
}) {
  const Icon = section.icon
  return (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      gap="$3"
      minHeight={320}
      paddingHorizontal={isDesktop ? '$6' : '$4'}
      paddingVertical="$6"
    >
      <YStack
        width={72}
        height={72}
        borderRadius={999}
        backgroundColor={ui.roseSurface}
        alignItems="center"
        justifyContent="center"
      >
        <Icon size={32} color={ui.brand} />
      </YStack>
      <XStack
        alignItems="center"
        gap={6}
        paddingHorizontal={10}
        paddingVertical={4}
        borderRadius={999}
        backgroundColor={ui.chip}
      >
        <Icons.Sparkles size={13} color={ui.brand} />
        <Text fontSize={11} fontWeight="700" color={ui.textSecondary} letterSpacing={0.4}>
          COMING SOON
        </Text>
      </XStack>
      <Text fontSize={14} color={ui.textSecondary} textAlign="center" maxWidth={420} lineHeight={21}>
        We're building this section. Check back soon.
      </Text>
    </YStack>
  )
}

// ============================================================================
// Small building blocks
// ============================================================================

function Card({ ui, children }: { ui: AppUiTokens; children: ReactNode }) {
  return (
    <YStack
      gap="$3.5"
      padding="$5"
      borderRadius={radius.card}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surface}
      style={getShadowStyle('sm')}
    >
      {children}
    </YStack>
  )
}


// Then find the SectionTitle component at the bottom and update it:

function SectionTitle({
  ui,
  icon,
  title,
  noMargin,
}: {
  ui: AppUiTokens
  icon: IconType
  title: string
  noMargin?: boolean
}) {
  const Icon = icon
  // Add a fallback in case Icon is undefined
  if (!Icon) {
    return (
      <XStack alignItems="center" gap="$2" marginBottom={noMargin ? 0 : '$1'}>
        <YStack
          width={30}
          height={30}
          borderRadius={radius.chip}
          backgroundColor={ui.roseSurface}
          alignItems="center"
          justifyContent="center"
        >
          <Icons.FileText size={16} color={ui.brand} />
        </YStack>
        <Text fontSize={15} fontWeight="800" color={ui.text} letterSpacing={-0.2}>
          {title}
        </Text>
      </XStack>
    )
  }
  
  return (
    <XStack alignItems="center" gap="$2" marginBottom={noMargin ? 0 : '$1'}>
      <YStack
        width={30}
        height={30}
        borderRadius={radius.chip}
        backgroundColor={ui.roseSurface}
        alignItems="center"
        justifyContent="center"
      >
        <Icon size={16} color={ui.brand} />
      </YStack>
      <Text fontSize={15} fontWeight="800" color={ui.text} letterSpacing={-0.2}>
        {title}
      </Text>
    </XStack>
  )
}