import { useCallback, useEffect, useState } from 'react'

import {
  adminReviewBlueVerificationRequest,
  fetchPendingBlueVerificationRequests,
  type BlueVerificationRequest,
} from '~/community/lib/blue-verification'
import { Button, Input, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { radius } from '~/config/tokens'

type QueueItem = BlueVerificationRequest & {
  full_name: string | null
  username: string | null
}

export function AdminBlueTickQueue({ onChanged }: { onChanged?: () => void }) {
  const toast = useAppToast()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<QueueItem[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const { items: next, error } = await fetchPendingBlueVerificationRequests()
      if (error) {
        toast.show('Could not load blue-tick queue', { tone: 'danger', message: error })
        return
      }
      setItems(next)
    } catch {
      toast.show('Could not load blue-tick queue', { tone: 'danger', message: 'Please try again.' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void reload()
  }, [reload])

  async function review(item: QueueItem, approve: boolean) {
    setBusyId(item.id)
    const { error } = await adminReviewBlueVerificationRequest({
      requestId: item.id,
      approve,
      note: notes[item.id] ?? null,
    })
    setBusyId(null)
    if (error) {
      toast.show(approve ? 'Approve failed' : 'Reject failed', {
        tone: 'danger',
        message: error,
      })
      return
    }
    toast.show(approve ? 'Blue tick granted' : 'Request rejected', { tone: 'success' })
    await reload()
    onChanged?.()
  }

  return (
    <YStack
      gap="$3"
      padding="$3"
      borderRadius={radius.card}
      borderWidth={1}
      borderColor="$borderColor"
      backgroundColor="$color2"
    >
      <XStack justifyContent="space-between" alignItems="center" gap="$2" flexWrap="wrap">
        <Text fontWeight="800" color="$color12">
          Blue-tick requests
        </Text>
        <Button size="$2" tone="outline" onPress={() => void reload()} disabled={loading}>
          Refresh
        </Button>
      </XStack>

      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <Text color="$color10">No pending requests.</Text>
      ) : (
        items.map((item) => (
          <YStack
            key={item.id}
            gap="$2"
            padding="$3"
            borderRadius={radius.card}
            borderWidth={1}
            borderColor="$borderColor"
            backgroundColor="$background"
          >
            <Text fontWeight="700" color="$color12">
              {item.full_name || item.username || item.user_id}
              {item.username ? ` (@${item.username})` : ''}
            </Text>
            <Text fontSize={12} color="$color10">
              {item.category} · {new Date(item.created_at).toLocaleString()}
            </Text>
            <Text fontSize={14} color="$color12">
              {item.statement}
            </Text>
            {item.evidence_urls.length ? (
              <Text fontSize={12} color="$color10">
                Evidence: {item.evidence_urls.join(' · ')}
              </Text>
            ) : null}
            <Input
              value={notes[item.id] ?? ''}
              onChangeText={(value) => setNotes((current) => ({ ...current, [item.id]: value }))}
              placeholder="Review note (optional)"
            />
            <XStack gap="$2" flexWrap="wrap">
              <Button
                size="$3"
                tone="primary"
                disabled={busyId === item.id}
                onPress={() => void review(item, true)}
              >
                Approve
              </Button>
              <Button
                size="$3"
                tone="destructive"
                disabled={busyId === item.id}
                onPress={() => void review(item, false)}
              >
                Reject
              </Button>
            </XStack>
          </YStack>
        ))
      )}
    </YStack>
  )
}
