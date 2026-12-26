import { useCallback, useEffect, useState } from 'react'
import { AppLink } from '~/components/navigation/AppLink'

import { CommunityCard } from '~/community/components/CommunityCard'
import { CommunityPageHeader } from '~/community/components/CommunityPageHeader'
import { CommunityShell } from '~/community/components/CommunityShell'
import { suggestHashtags, type HashtagSuggestion } from '~/community/lib/network'
import { useCommunityUi } from '~/community/lib/community-theme'
import { Button, Spinner, Text, XStack, YStack } from '~/components/ui/chrome'
import { communityRoutes } from '~/lib/routes'

export function HashtagBrowseScreen() {
  const communityUi = useCommunityUi()
  const [tags, setTags] = useState<HashtagSuggestion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const next = await suggestHashtags('', 36)
      setTags(next)
    } catch {
      setTags([])
      setError('Could not load hashtags right now.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <CommunityShell>
      <YStack gap="$4" width="100%">
        <CommunityPageHeader
          title="Hashtags"
          subtitle="Browse popular topics and open a hashtag feed."
        />
        <CommunityCard padding={16} gap={16}>
          {loading ? (
            <YStack alignItems="center" paddingVertical="$6">
              <Spinner size="large" />
            </YStack>
          ) : error ? (
            <YStack gap="$3">
              <Text color={communityUi.textMuted}>{error}</Text>
              <Button tone="outline" alignSelf="flex-start" onPress={() => void load()}>
                Try again
              </Button>
            </YStack>
          ) : tags.length === 0 ? (
            <Text color={communityUi.textMuted}>
              No hashtags yet. Open a post and tap a #topic to start a feed.
            </Text>
          ) : (
            <XStack flexWrap="wrap" gap="$2">
              {tags.map((item) => (
                <AppLink key={item.tag} href={communityRoutes.hashtag(item.tag)} asChild>
                  <XStack
                    paddingHorizontal={14}
                    paddingVertical={8}
                    borderRadius={999}
                    borderWidth={1}
                    borderColor={communityUi.border}
                    backgroundColor={communityUi.cardBg}
                    cursor="pointer"
                    accessibilityRole="link"
                    accessibilityLabel={`Open hashtag ${item.tag}`}
                  >
                    <Text fontSize={14} fontWeight="700" color={communityUi.brand}>
                      #{item.tag}
                    </Text>
                    {item.usage_count ? (
                      <Text fontSize={12} color={communityUi.textMuted} marginLeft={6}>
                        {item.usage_count}
                      </Text>
                    ) : null}
                  </XStack>
                </AppLink>
              ))}
            </XStack>
          )}
        </CommunityCard>
      </YStack>
    </CommunityShell>
  )
}
