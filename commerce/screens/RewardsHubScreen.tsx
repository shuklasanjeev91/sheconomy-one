import { useCallback, useEffect, useMemo, useState } from 'react'
import { Share } from 'react-native'
import { AppLink } from '~/components/navigation/AppLink'

import { CommercePanel } from '~/commerce/components/CommercePanel'
import { Input } from '~/components/ui/Input'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Button,
  Icons,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { getShadowStyle, radius } from '~/config/tokens'
import { useAppLayout } from '~/hooks/useAppLayout'
import { formatOrderDate } from '~/lib/orders/order.utils'
import { toUserFacingError } from '~/lib/errors/user-facing'
import {
  MIN_REDEEM_POINTS,
  POINTS_PER_INR,
  REWARDS_BRAND,
  REWARDS_HOW_TO_EARN,
  fetchRewardsStatus,
  getInviteShareUrlWithRewardsUtm,
  normalizeRedeemPoints,
  pointsToInr,
  redeemShePoints,
  shePointsLedgerLabel,
  type RewardsStatus,
} from '~/lib/rewards'
import { ensureReferralCode } from '~/lib/referral/invite'
import { commerceRoutes } from '~/lib/routes'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useSupabase } from '~/providers/SupabaseProvider'
import {
  fetchPlatformWalletStatus,
  type PlatformWalletStatus,
} from '~/lib/wallet/platform-wallet'

export function RewardsHubScreen() {
  const ui = useAppUi()
  const toast = useAppToast()
  const { user, isLoading: authLoading } = useSupabase()
  const { isDesktop, safeBottom } = useAppLayout()

  const [rewards, setRewards] = useState<RewardsStatus | null>(null)
  const [wallet, setWallet] = useState<PlatformWalletStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [inviteCode, setInviteCode] = useState<string | null>(null)
  const [redeemInput, setRedeemInput] = useState('')
  const [redeeming, setRedeeming] = useState(false)

  const load = useCallback(async () => {
    if (!user?.id) {
      setRewards(null)
      setWallet(null)
      return
    }
    setLoading(true)
    try {
      const [nextRewards, nextWallet, codeResult] = await Promise.all([
        fetchRewardsStatus(user.id),
        fetchPlatformWalletStatus('user', user.id),
        ensureReferralCode(user.id),
      ])
      setRewards(nextRewards)
      setWallet(nextWallet)
      setInviteCode(codeResult.code)
      if (nextRewards && nextRewards.pointsBalance >= MIN_REDEEM_POINTS) {
        setRedeemInput(
          String(
            normalizeRedeemPoints(nextRewards.pointsBalance) || MIN_REDEEM_POINTS,
          ),
        )
      }
    } catch (error) {
      toast.show('Could not load Rewards', {
        tone: 'danger',
        message: toUserFacingError(error, 'Try again shortly.'),
      })
    } finally {
      setLoading(false)
    }
  }, [toast, user?.id])

  useEffect(() => {
    void load()
  }, [load])

  const redeemPreview = useMemo(() => {
    const pts = normalizeRedeemPoints(Number(redeemInput) || 0)
    return { points: pts, inr: pointsToInr(pts) }
  }, [redeemInput])

  async function handleRedeem() {
    if (!user?.id) return
    setRedeeming(true)
    try {
      const result = await redeemShePoints(Number(redeemInput) || 0)
      if (!result.ok) {
        toast.show('Could not redeem', { tone: 'warning', message: result.error })
        return
      }
      toast.show('ShePoints redeemed', {
        tone: 'success',
        message: `₹${result.inr} added to your wallet.`,
      })
      await load()
    } finally {
      setRedeeming(false)
    }
  }

  async function handleInviteShare() {
    if (!inviteCode) {
      toast.show('Invite not ready', {
        tone: 'warning',
        message: 'Try refreshing in a moment.',
      })
      return
    }
    const url = getInviteShareUrlWithRewardsUtm(inviteCode)
    try {
      await Share.share({
        message: `${REWARDS_BRAND.tagline}\nJoin me on SHEconomy — earn Rewards while sellers keep 100%.\n${url}`,
        url,
      })
    } catch {
      // user cancelled
    }
  }

  if (authLoading) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" minHeight={360}>
        <Spinner size="large" />
      </YStack>
    )
  }

  if (!user) {
    return (
      <YStack
        flex={1}
        alignItems="center"
        justifyContent="center"
        padding="$6"
        gap="$3"
      >
        <Icons.Gift size={28} color={ui.textMuted} />
        <Text fontSize={16} fontWeight="700" color={ui.text}>
          Sign in to view Rewards
        </Text>
        <Text fontSize={13} color={ui.textSecondary} textAlign="center">
          {REWARDS_BRAND.tagline}
        </Text>
      </YStack>
    )
  }

  return (
    <YStack
      width="100%"
      maxWidth="100%"
      alignSelf="stretch"
      gap="$4"
      paddingHorizontal={isDesktop ? '$6' : '$4'}
      paddingTop={isDesktop ? '$6' : '$4'}
      paddingBottom={(isDesktop ? 32 : 24) + safeBottom}
    >
      <YStack gap="$1">
        <Text fontSize={isDesktop ? 26 : 22} fontWeight="800" color={ui.text}>
          {REWARDS_BRAND.name}
        </Text>
        <Text fontSize={13} color={ui.textSecondary} lineHeight={19}>
          {REWARDS_BRAND.tagline}
        </Text>
      </YStack>

      <YStack
        gap="$4"
        padding="$5"
        borderRadius={radius.card}
        borderWidth={1}
        borderColor={ui.borderSubtle}
        backgroundColor={ui.surface}
        style={getShadowStyle('sm')}
      >
        <XStack justifyContent="space-between" alignItems="flex-start" gap="$3" flexWrap="wrap">
          <YStack gap="$1">
            <Text fontSize={12} color={ui.textMuted}>
              ShePoints
            </Text>
            <Text fontSize={28} fontWeight="800" color={ui.text}>
              {loading && !rewards ? '…' : (rewards?.pointsBalance ?? 0)}
            </Text>
            <Text fontSize={12} color={ui.textSecondary}>
              ≈ ₹{rewards?.redeemableInr ?? 0} · {POINTS_PER_INR} pts = ₹1
            </Text>
          </YStack>
          <YStack gap="$1" alignItems="flex-end">
            <Text fontSize={12} color={ui.textMuted}>
              Wallet cash
            </Text>
            <Text fontSize={20} fontWeight="800" color={ui.text}>
              ₹{Number(wallet?.balance ?? 0).toFixed(2)}
            </Text>
            <AppLink href={commerceRoutes.wallet}>
              <Text fontSize={13} color={ui.brand} fontWeight="600">
                Open wallet
              </Text>
            </AppLink>
          </YStack>
        </XStack>

        <XStack gap="$2" flexWrap="wrap">
          <Button
            tone="primary"
            icon={<Icons.Share size={15} />}
            onPress={() => void handleInviteShare()}
          >
            Invite for Rewards
          </Button>
          <AppLink href={commerceRoutes.home}>
            <Button tone="outline">Shop & earn</Button>
          </AppLink>
        </XStack>
      </YStack>

      <CommercePanel>
        <Text fontSize={15} fontWeight="700" color={ui.text}>
          Redeem ShePoints
        </Text>
        <Text fontSize={13} color={ui.textSecondary}>
          Minimum {MIN_REDEEM_POINTS} pts. Credits land in your wallet for checkout.
        </Text>
        <XStack gap="$2" alignItems="center" flexWrap="wrap">
          <Input
            value={redeemInput}
            onChangeText={setRedeemInput}
            keyboardType="number-pad"
            width={140}
            placeholder={String(MIN_REDEEM_POINTS)}
          />
          <Button
            tone="primary"
            disabled={redeeming || redeemPreview.points < MIN_REDEEM_POINTS}
            onPress={() => void handleRedeem()}
          >
            {redeeming ? 'Redeeming…' : `Get ₹${redeemPreview.inr}`}
          </Button>
        </XStack>
      </CommercePanel>

      <CommercePanel>
        <Text fontSize={15} fontWeight="700" color={ui.text}>
          How to earn
        </Text>
        <YStack gap="$3">
          {REWARDS_HOW_TO_EARN.map((row) => (
            <YStack key={row.id} gap="$1">
              <Text fontWeight="600" color={ui.text} fontSize={14}>
                {row.title}
              </Text>
              <Text fontSize={13} color={ui.textSecondary}>
                {row.detail}
              </Text>
            </YStack>
          ))}
        </YStack>
      </CommercePanel>

      <CommercePanel>
        <Text fontSize={15} fontWeight="700" color={ui.text}>
          How we stay free
        </Text>
        <Text fontSize={13} color={ui.textSecondary} lineHeight={19}>
          {REWARDS_BRAND.howWeStayFree}
        </Text>
      </CommercePanel>

      <CommercePanel>
        <Text fontSize={15} fontWeight="700" color={ui.text}>
          ShePoints activity
        </Text>
        <YStack gap="$2">
          {(rewards?.ledger ?? []).length === 0 ? (
            <Text color={ui.textSecondary} fontSize={13}>
              No ShePoints yet — shop, post, or join Co-Work.
            </Text>
          ) : (
            rewards!.ledger.map((row) => (
              <XStack
                key={row.id}
                justifyContent="space-between"
                alignItems="center"
                gap="$2"
                paddingVertical="$1"
              >
                <YStack flex={1} gap={2}>
                  <Text fontWeight="600" color={ui.text} fontSize={14}>
                    {shePointsLedgerLabel(row.entry_type, row.direction)}
                  </Text>
                  <Text fontSize={12} color={ui.textSecondary}>
                    {formatOrderDate(row.created_at)}
                    {row.description ? ` · ${row.description}` : ''}
                  </Text>
                </YStack>
                <Text
                  fontWeight="700"
                  color={row.direction === 'credit' ? ui.success : ui.text}
                >
                  {row.direction === 'credit' ? '+' : '−'}
                  {row.points}
                </Text>
              </XStack>
            ))
          )}
        </YStack>
      </CommercePanel>
    </YStack>
  )
}
