import { useEffect, useState } from 'react'

import {
  BLUE_VERIFICATION_CATEGORIES,
  cancelBlueVerificationRequest,
  canApplyForBlueTick,
  fetchLatestBlueVerificationRequest,
  submitBlueVerificationRequest,
  type BlueVerificationCategory,
  type BlueVerificationRequest,
} from '~/community/lib/blue-verification'
import {
  AppBottomSheet,
  Button,
  Input,
  Text,
  XStack,
  YStack,
  useAppToast,
} from '~/components/ui'
import { useAppUi } from '~/lib/theme/useAppUi'

const CATEGORY_LABELS: Record<BlueVerificationCategory, string> = {
  identity: 'Identity',
  creator: 'Creator',
  business: 'Business',
  notable: 'Notable / public figure',
}

type BlueVerificationApplySheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  isVerified: boolean
  blueVerified: boolean
  profileCompletion: number | null | undefined
  onSubmitted?: () => void
}

export function BlueVerificationApplySheet({
  open,
  onOpenChange,
  userId,
  isVerified,
  blueVerified,
  profileCompletion,
  onSubmitted,
}: BlueVerificationApplySheetProps) {
  const ui = useAppUi()
  const toast = useAppToast()
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [latest, setLatest] = useState<BlueVerificationRequest | null>(null)
  const [category, setCategory] = useState<BlueVerificationCategory>('identity')
  const [statement, setStatement] = useState('')
  const [evidence, setEvidence] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    void fetchLatestBlueVerificationRequest(userId)
      .then(({ data, error }) => {
        if (cancelled) return
        setLoading(false)
        if (error) {
          toast.show('Could not load verification status', { tone: 'danger', message: error })
          return
        }
        setLatest(data)
      })
      .catch(() => {
        if (cancelled) return
        setLoading(false)
        toast.show('Could not load verification status', { tone: 'danger' })
      })
    return () => {
      cancelled = true
    }
  }, [open, userId, toast])

  const eligibility = canApplyForBlueTick({
    isVerified,
    blueVerified,
    profileCompletion,
    pendingRequest: latest,
  })

  async function handleSubmit() {
    setBusy(true)
    const urls = evidence
      .split(/[\n,]/)
      .map((part) => part.trim())
      .filter(Boolean)
    const { data, error } = await submitBlueVerificationRequest({
      category,
      statement,
      evidenceUrls: urls,
    })
    setBusy(false)
    if (error) {
      toast.show('Could not submit request', { tone: 'danger', message: error })
      return
    }
    setLatest(data)
    toast.show('Request submitted', { tone: 'success' })
    onSubmitted?.()
  }

  async function handleCancel() {
    if (!latest || latest.status !== 'pending') return
    setBusy(true)
    const { data, error } = await cancelBlueVerificationRequest(latest.id)
    setBusy(false)
    if (error) {
      toast.show('Could not cancel request', { tone: 'danger', message: error })
      return
    }
    setLatest(data)
    toast.show('Request cancelled', { tone: 'success' })
    onSubmitted?.()
  }

  return (
    <AppBottomSheet open={open} onOpenChange={onOpenChange} title="Get verified" scrollable>
      <YStack gap="$4" paddingBottom="$4">
        {loading ? (
          <Text color={ui.textMuted}>Loading…</Text>
        ) : blueVerified ? (
          <Text color={ui.text}>You already have a blue tick.</Text>
        ) : latest?.status === 'pending' ? (
          <YStack gap="$3">
            <Text fontWeight="700">Request pending</Text>
            <Text color={ui.textMuted} fontSize={14} lineHeight={20}>
              We are reviewing your {CATEGORY_LABELS[latest.category]} request. You will see the
              blue tick on your profile if it is approved.
            </Text>
            <Text fontSize={14}>{latest.statement}</Text>
            <Button tone="outline" onPress={handleCancel} disabled={busy}>
              Cancel request
            </Button>
          </YStack>
        ) : (
          <YStack gap="$3">
            {latest?.status === 'rejected' ? (
              <YStack
                gap="$1"
                padding="$3"
                borderRadius={10}
                backgroundColor={ui.surfaceMuted ?? ui.surface}
                borderWidth={1}
                borderColor={ui.borderSubtle}
              >
                <Text fontWeight="700">Previous request declined</Text>
                {latest.review_note ? (
                  <Text fontSize={14} color={ui.textMuted}>
                    {latest.review_note}
                  </Text>
                ) : (
                  <Text fontSize={14} color={ui.textMuted}>
                    You can update your statement and apply again.
                  </Text>
                )}
              </YStack>
            ) : null}

            {!eligibility.ok && latest?.status !== 'rejected' ? (
              <Text color={ui.textMuted}>{eligibility.reason}</Text>
            ) : (
              <>
                <Text fontSize={14} color={ui.textMuted} lineHeight={20}>
                  Blue tick is an identity badge, separate from human verification. Tell us why your
                  profile should be verified.
                </Text>

                <Text fontWeight="600" fontSize={13}>
                  Category
                </Text>
                <XStack gap="$2" flexWrap="wrap">
                  {BLUE_VERIFICATION_CATEGORIES.map((value) => {
                    const selected = category === value
                    return (
                      <Button
                        key={value}
                        size="$2"
                        tone={selected ? 'primary' : 'outline'}
                        onPress={() => setCategory(value)}
                      >
                        {CATEGORY_LABELS[value]}
                      </Button>
                    )
                  })}
                </XStack>

                <Text fontWeight="600" fontSize={13}>
                  Why should we verify you?
                </Text>
                <Input
                  value={statement}
                  onChangeText={setStatement}
                  placeholder="Share your public identity, work, or audience (min 20 characters)"
                  multiline
                  minHeight={100}
                  textAlignVertical="top"
                />

                <Text fontWeight="600" fontSize={13}>
                  Evidence links (optional)
                </Text>
                <Input
                  value={evidence}
                  onChangeText={setEvidence}
                  placeholder="One URL per line — LinkedIn, news, website…"
                  multiline
                  minHeight={72}
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Button
                  tone="primary"
                  onPress={handleSubmit}
                  disabled={busy || statement.trim().length < 20}
                >
                  {busy ? 'Submitting…' : 'Submit for review'}
                </Button>
              </>
            )}
          </YStack>
        )}
      </YStack>
    </AppBottomSheet>
  )
}
