import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { ScreenCenter, ScreenFill } from '~/components/layout'
import { Button, Icons, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { resolveMeetingRecordingShare } from '~/co-work/lib/meeting-recording-client'
import { publishRecordingAsClassLesson } from '~/co-work/lib/publish-recording'
import { useCoWorkTheme } from '~/co-work/lib/theme'
import { classRoutes, coWorkRoutes } from '~/lib/routes'
import { developerErrorText } from '~/lib/errors/user-facing'
import { navigateApp } from '~/lib/platform/navigate'
import { openExternalUrl } from '~/lib/platform/openUrl'
import { useSupabase } from '~/providers/SupabaseProvider'

type MeetingRecordingPlaybackScreenProps = {
  token: string
}

export function MeetingRecordingPlaybackScreen({ token }: MeetingRecordingPlaybackScreenProps) {
  const { ui: coworkUi } = useCoWorkTheme()
  const toast = useAppToast()
  const { user } = useSupabase()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null)
  const [recordingId, setRecordingId] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [meta, setMeta] = useState<{
    durationSeconds?: number | null
    createdAt?: string | null
  }>({})

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      if (!token.trim()) {
        setError('This recording link is incomplete.')
        setLoading(false)
        return
      }

      try {
        const result = await resolveMeetingRecordingShare(token.trim())
        if (cancelled) return
        if (!result.ok || !result.playbackUrl) {
          setError(result.error || 'Recording unavailable')
          setPlaybackUrl(null)
          setRecordingId(null)
          return
        }

        setPlaybackUrl(result.playbackUrl)
        setRecordingId(result.recordingId ?? null)
        setMeta({
          durationSeconds: result.durationSeconds,
          createdAt: result.createdAt,
        })
      } catch {
        if (cancelled) return
        setError('Could not load this recording. Try again.')
        setPlaybackUrl(null)
        setRecordingId(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [token])

  async function handlePublishAsClass() {
    if (!user?.id) {
      toast.show('Sign in to publish', { tone: 'default' })
      return
    }
    if (!recordingId) {
      toast.show('Recording id missing', { tone: 'warning' })
      return
    }
    setPublishing(true)
    try {
      const result = await publishRecordingAsClassLesson({
        userId: user.id,
        recordingId,
        meetingTitle: 'Meeting recording',
      })
      if (result.error) {
        toast.show('Could not publish lesson', { tone: 'danger', message: result.error })
        return
      }
      toast.show('Published to Class', {
        tone: 'success',
        message: 'Lesson created with a durable recording link.',
      })
      navigateApp(classRoutes.home)
    } finally {
      setPublishing(false)
    }
  }

  if (loading) {
    return (
      <ScreenCenter backgroundColor={coworkUi.pageBg}>
        <Spinner size="large" color={coworkUi.brandLight} />
        <Text color={coworkUi.textSecondary} marginTop="$3">
          Opening recording…
        </Text>
      </ScreenCenter>
    )
  }

  if (error || !playbackUrl) {
    return (
      <ScreenCenter backgroundColor={coworkUi.pageBg} padding="$6" gap="$4">
        <YStack
          width={56}
          height={56}
          borderRadius={999}
          alignItems="center"
          justifyContent="center"
          backgroundColor={coworkUi.brandMuted}
        >
          <Icons.AlertTriangle size={24} color={coworkUi.brandLight} />
        </YStack>
        <Text fontSize={18} fontWeight="700" color={coworkUi.text} textAlign="center">
          Recording unavailable
        </Text>
        <Text color={coworkUi.textSecondary} textAlign="center">
          {developerErrorText(error)}
        </Text>
        <Button tone="outline" borderRadius={999} onPress={() => navigateApp(coWorkRoutes.home)}>
          Back to Meetings
        </Button>
      </ScreenCenter>
    )
  }

  const durationLabel =
    meta.durationSeconds && meta.durationSeconds > 0
      ? `${Math.floor(meta.durationSeconds / 60)}:${(meta.durationSeconds % 60)
          .toString()
          .padStart(2, '0')}`
      : null

  return (
    <ScreenFill backgroundColor={coworkUi.pageBg} padding="$4" gap="$4">
      <YStack gap="$2" width="100%" maxWidth="100%" alignSelf="stretch">
        <Text fontSize={22} fontWeight="800" color={coworkUi.text}>
          Meeting recording
        </Text>
        <Text color={coworkUi.textSecondary} fontSize={13}>
          {[
            durationLabel ? `Duration ${durationLabel}` : null,
            meta.createdAt ? new Date(meta.createdAt).toLocaleString() : null,
            'Link expires soon for security',
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </YStack>

      <YStack
        flex={1}
        width="100%"
        maxWidth="100%"
        alignSelf="stretch"
        borderRadius={18}
        overflow="hidden"
        backgroundColor={coworkUi.surface}
        borderWidth={1}
        borderColor={coworkUi.border}
        minHeight={280}
      >
        {Platform.OS === 'web' ? (
          <video
            src={playbackUrl}
            controls
            playsInline
            style={{ width: '100%', height: '100%', minHeight: 280, background: '#000' }}
          />
        ) : (
          <YStack flex={1} alignItems="center" justifyContent="center" gap="$3" padding="$6">
            <Text color={coworkUi.text} textAlign="center">
              Tap below to play or download this recording on your device.
            </Text>
            <Button
              tone="primary"
              borderRadius={999}
              icon={<Icons.Download size={16} color="white" />}
              onPress={() => void openExternalUrl(playbackUrl)}
            >
              Open recording
            </Button>
          </YStack>
        )}
      </YStack>

      <XStack width="100%" maxWidth="100%" alignSelf="stretch" gap="$2" flexWrap="wrap">
        {Platform.OS === 'web' ? (
          <Button
            tone="outline"
            borderRadius={999}
            borderColor={coworkUi.border}
            color={coworkUi.text}
            icon={<Icons.Download size={16} color={coworkUi.text} />}
            onPress={() => void openExternalUrl(playbackUrl)}
          >
            Download MP4
          </Button>
        ) : null}
        {recordingId ? (
          <Button
            tone="primary"
            borderRadius={999}
            disabled={publishing}
            icon={
              publishing ? (
                <Spinner size="small" color="white" />
              ) : (
                <Icons.GraduationCap size={16} color="white" />
              )
            }
            onPress={() => void handlePublishAsClass()}
          >
            {publishing ? 'Publishing…' : 'Publish as Class lesson'}
          </Button>
        ) : null}
      </XStack>
    </ScreenFill>
  )
}
