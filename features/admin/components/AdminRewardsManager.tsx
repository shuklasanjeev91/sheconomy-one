import { useCallback, useEffect, useState } from 'react'

import { Input } from '~/components/ui/Input'
import { useAppToast } from '~/components/ui/useAppToast'
import {
  Button,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { getShadowStyle, radius } from '~/config/tokens'
import { useAppLayout } from '~/hooks/useAppLayout'
import {
  adminAdjustShePoints,
  fetchAdminRewardsKpis,
} from '~/lib/rewards'
import { useAppUi } from '~/lib/theme/useAppUi'

function formatInr(value: number) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value)
  } catch {
    return `₹${Math.round(value)}`
  }
}

export function AdminRewardsManager() {
  const ui = useAppUi()
  const toast = useAppToast()
  const { isDesktop, safeBottom } = useAppLayout()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [kpis, setKpis] = useState<Awaited<ReturnType<typeof fetchAdminRewardsKpis>> | null>(
    null,
  )
  const [userId, setUserId] = useState('')
  const [points, setPoints] = useState('100')
  const [reason, setReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const result = await fetchAdminRewardsKpis(30)
    if (!result.ok) {
      setError(result.error || 'Could not load KPIs')
      setKpis(null)
    } else {
      setKpis(result)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleAdjust() {
    const pts = Number(points)
    if (!userId.trim() || !Number.isFinite(pts) || pts === 0) {
      toast.show('Invalid input', {
        tone: 'warning',
        message: 'Enter a user id and non-zero points (negative to debit).',
      })
      return
    }
    setAdjusting(true)
    try {
      const result = await adminAdjustShePoints({
        userId: userId.trim(),
        points: pts,
        reason: reason.trim() || undefined,
      })
      if (!result.ok) {
        toast.show('Adjust failed', { tone: 'danger', message: result.error })
        return
      }
      toast.show('ShePoints adjusted', {
        tone: 'success',
        message: `New balance: ${result.balance ?? '—'}`,
      })
      await load()
    } finally {
      setAdjusting(false)
    }
  }

  const cards = [
    { label: 'Cashback out', value: formatInr(kpis?.cashbackOut ?? 0) },
    { label: 'Cashback clawback', value: formatInr(kpis?.cashbackClawback ?? 0) },
    { label: 'Points → wallet', value: formatInr(kpis?.pointsRedeemInr ?? 0) },
    { label: 'Referral out', value: formatInr(kpis?.referralOut ?? 0) },
    { label: 'Net Rewards cash', value: formatInr(kpis?.rewardsCashOutNet ?? 0) },
    { label: 'ShePoints earned', value: String(kpis?.shepointsEarned ?? 0) },
    { label: 'ShePoints redeemed', value: String(kpis?.shepointsRedeemed ?? 0) },
    { label: 'Invite attaches', value: String(kpis?.inviteAttaches ?? 0) },
  ]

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
          Rewards
        </Text>
        <Text fontSize={13} color={ui.textSecondary} lineHeight={19}>
          Monetization-funded cashback & ShePoints (last {kpis?.days ?? 30} days). Never funded by
          seller commission.
        </Text>
      </YStack>

      <XStack gap="$2">
        <Button tone="outline" disabled={loading} onPress={() => void load()}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </Button>
      </XStack>

      {error ? (
        <Text color={ui.danger} fontSize={13}>
          {error}
        </Text>
      ) : null}

      {loading && !kpis ? (
        <Spinner />
      ) : (
        <XStack gap="$3" flexWrap="wrap">
          {cards.map((card) => (
            <YStack
              key={card.label}
              width={isDesktop ? 200 : '46%'}
              gap="$1"
              padding="$4"
              borderRadius={radius.card}
              borderWidth={1}
              borderColor={ui.borderSubtle}
              backgroundColor={ui.surface}
              style={getShadowStyle('sm')}
            >
              <Text fontSize={12} color={ui.textMuted}>
                {card.label}
              </Text>
              <Text fontSize={18} fontWeight="800" color={ui.text}>
                {card.value}
              </Text>
            </YStack>
          ))}
        </XStack>
      )}

      <YStack
        gap="$3"
        padding="$5"
        borderRadius={radius.card}
        borderWidth={1}
        borderColor={ui.borderSubtle}
        backgroundColor={ui.surface}
        style={getShadowStyle('sm')}
      >
        <Text fontSize={15} fontWeight="700" color={ui.text}>
          Adjust ShePoints
        </Text>
        <Input
          value={userId}
          onChangeText={setUserId}
          placeholder="User UUID"
          autoCapitalize="none"
        />
        <XStack gap="$2" flexWrap="wrap">
          <Input
            value={points}
            onChangeText={setPoints}
            placeholder="Points (+/−)"
            keyboardType="numbers-and-punctuation"
            width={140}
          />
          <Input
            flex={1}
            value={reason}
            onChangeText={setReason}
            placeholder="Reason (optional)"
          />
        </XStack>
        <Button tone="primary" disabled={adjusting} onPress={() => void handleAdjust()}>
          {adjusting ? 'Saving…' : 'Apply adjustment'}
        </Button>
      </YStack>
    </YStack>
  )
}
