import { createElement, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Image, Platform } from 'react-native'

import { classProgramPlayerMaxHeight } from '~/class/lib/program-player-layout'
import { extractYoutubeVideoId, getProgramThumbnailUrl, type Program } from '~/class/lib/programs'

const MediaLightbox = lazy(() =>
  import('~/components/media/MediaLightbox').then((module) => ({ default: module.MediaLightbox })),
)
const YoutubeWatchPlayer = lazy(() =>
  import('~/class/components/YoutubeWatchPlayer').then((module) => ({
    default: module.YoutubeWatchPlayer,
  })),
)
import {
  Button,
  Icons,
  Text,
  YStack,
} from '~/components/ui/chrome'
import { isVideoMediaUrl } from '~/community/lib/post-media'
import { isUnavailableLegacyMediaUrl, normalizePublicMediaUrl } from '~/lib/media/cdn-url'
import { withDisplayImageSize } from '~/lib/media/display-image-url'
import { videoSrcWithFirstFrame } from '~/lib/media/video-thumbnail'
import { openUrl } from '~/lib/platform/openUrl'
import { useStableWindowDimensions } from '~/hooks/useStableWindowDimensions'
import { useAppUi } from '~/lib/theme/useAppUi'

type ProgramMediaPlayerProps = {
  program: Program
  /** When true, media attempts to start automatically (detail watch). */
  autoPlay?: boolean
  onEnded?: () => void
}

export function ProgramMediaPlayer(props: ProgramMediaPlayerProps) {
  const { width, height } = useStableWindowDimensions()
  const maxHeight = classProgramPlayerMaxHeight(width, height)
  const player = <ProgramMediaPlayerFrame {...props} />
  if (maxHeight == null) return player
  return (
    <YStack width="100%" height={maxHeight} maxHeight={maxHeight} overflow="hidden" borderRadius={12}>
      {player}
    </YStack>
  )
}

function ProgramMediaPlayerFrame({
  program,
  autoPlay = true,
  onEnded,
}: ProgramMediaPlayerProps) {
  const ui = useAppUi()
  const rawMediaUrl = program.video_url || program.audio_url
  const normalizedMedia = rawMediaUrl ? normalizePublicMediaUrl(rawMediaUrl) || rawMediaUrl : null
  const mediaUrl =
    normalizedMedia &&
    !isUnavailableLegacyMediaUrl(rawMediaUrl) &&
    !isUnavailableLegacyMediaUrl(normalizedMedia)
      ? normalizedMedia
      : null
  const rawPoster = getProgramThumbnailUrl(program)
  const posterSource = rawPoster ? normalizePublicMediaUrl(rawPoster) || rawPoster : null
  const poster = posterSource ? withDisplayImageSize(posterSource, { width: 800, quality: 72 }) : null
  const [lightboxOpen, setLightboxOpen] = useState(false)

  if (!mediaUrl) {
    return (
      <>
        <YStack
          width="100%"
          aspectRatio={16 / 9}
          borderRadius={12}
          backgroundColor={ui.surfaceMuted}
          alignItems="center"
          justifyContent="center"
          gap="$2"
          overflow="hidden"
          cursor={poster ? 'zoom-in' : undefined}
          onPress={poster ? () => setLightboxOpen(true) : undefined}
        >
          {poster ? (
            Platform.OS === 'web' ? (
              createElement('img', {
                src: poster,
                alt: program.title,
                loading: 'eager',
                fetchPriority: 'high',
                decoding: 'sync',
                style: { width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 },
              })
            ) : (
              <Image
                source={{ uri: poster }}
                style={{ width: '100%', height: '100%', borderRadius: 12 }}
                resizeMode="cover"
                accessibilityLabel={program.title}
              />
            )
          ) : (
            <>
              <Icons.Radio size={40} color={ui.icon} />
              <Text color={ui.textSecondary}>Media unavailable</Text>
            </>
          )}
        </YStack>
        {poster && lightboxOpen ? (
          <Suspense fallback={null}>
            <MediaLightbox
              items={[{ url: poster, kind: 'image', alt: program.title }]}
              open={lightboxOpen}
              onOpenChange={setLightboxOpen}
            />
          </Suspense>
        ) : null}
      </>
    )
  }

  const youtubeId = program.video_url ? extractYoutubeVideoId(program.video_url) : null
  if (youtubeId) {
    return (
      <Suspense
        fallback={
          poster ? (
            createElement('img', {
              src: poster,
              alt: program.title,
              loading: 'eager',
              fetchPriority: 'high',
              decoding: 'sync',
              style: { width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: 12 },
            })
          ) : (
            <YStack width="100%" aspectRatio={16 / 9} backgroundColor={ui.surfaceMuted} />
          )
        }
      >
        <YoutubeWatchPlayer
          youtubeId={youtubeId}
          title={program.title}
          autoPlay={autoPlay}
          onEnded={onEnded}
        />
      </Suspense>
    )
  }

  if (program.video_url && mediaUrl && isVideoMediaUrl(program.video_url)) {
    if (Platform.OS === 'web') {
      return (
        <WebFileWatchPlayer
          src={mediaUrl}
          poster={poster}
          autoPlay={autoPlay}
          onEnded={onEnded}
        />
      )
    }
    return (
      <NativeFileWatchPlayer
        uri={mediaUrl}
        posterUri={poster}
        autoPlay={autoPlay}
        onEnded={onEnded}
      />
    )
  }

  if (Platform.OS === 'web') {
    return (
      <WebProgramMediaPlayer
        program={program}
        mediaUrl={mediaUrl}
        poster={poster}
        autoPlay={autoPlay}
        onEnded={onEnded}
      />
    )
  }

  return (
    <NativeProgramMediaPlayer
      program={program}
      mediaUrl={mediaUrl}
      poster={poster}
      autoPlay={autoPlay}
      onEnded={onEnded}
    />
  )
}

function WebFileWatchPlayer({
  src,
  poster,
  autoPlay,
  onEnded,
}: {
  src: string
  poster: string | null
  autoPlay: boolean
  onEnded?: () => void
}) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const onEndedRef = useRef(onEnded)
  onEndedRef.current = onEnded
  const [started, setStarted] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const handleEnded = () => onEndedRef.current?.()
    node.addEventListener('ended', handleEnded)
    return () => node.removeEventListener('ended', handleEnded)
  }, [started])

  if (!started) {
    return createElement(
      'button',
      {
        type: 'button',
        'aria-label': 'Play video',
        onClick: () => setStarted(true),
        style: {
          position: 'relative',
          display: 'block',
          width: '100%',
          aspectRatio: '16 / 9',
          padding: 0,
          border: 0,
          borderRadius: 12,
          overflow: 'hidden',
          backgroundColor: '#000',
          cursor: 'pointer',
        },
      },
      poster
        ? createElement('img', {
            src: poster,
            alt: 'Play video',
            loading: 'eager',
            fetchPriority: 'high',
            decoding: 'sync',
            style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' },
          })
        : null,
    )
  }

  return createElement('video', {
    ref,
    src: videoSrcWithFirstFrame(src),
    controls: true,
    playsInline: true,
    autoPlay: true,
    preload: 'metadata',
    poster: poster ?? undefined,
    style: { width: '100%', aspectRatio: '16 / 9', borderRadius: 12, backgroundColor: '#000' },
  })
}

function NativeFileWatchPlayer({
  uri,
  posterUri,
  autoPlay,
  onEnded,
}: {
  uri: string
  posterUri: string | null
  autoPlay: boolean
  onEnded?: () => void
}) {
  const [NativeVideoFile, setNativeVideoFile] = useState<React.ComponentType<{
    uri: string
    posterUri?: string | null
    autoPlay?: boolean
    onEnded?: () => void
  }> | null>(null)

  useEffect(() => {
    void import('~/lib/native/NativeMediaPlayers').then((module) => {
      setNativeVideoFile(() => module.NativeVideoFile)
    })
  }, [])

  if (!NativeVideoFile) {
    return <YStack width="100%" aspectRatio={16 / 9} borderRadius={12} backgroundColor="#000" />
  }

  return (
    <NativeVideoFile uri={uri} posterUri={posterUri} autoPlay={autoPlay} onEnded={onEnded} />
  )
}

function WebProgramMediaPlayer({
  program,
  mediaUrl,
  poster,
  autoPlay,
  onEnded,
}: {
  program: Program
  mediaUrl: string
  poster: string | null
  autoPlay: boolean
  onEnded?: () => void
}) {
  if (program.video_url && /\.(mp4|webm|m3u8)(\?|$)/i.test(program.video_url)) {
    return (
      <WebFileWatchPlayer
        src={mediaUrl}
        poster={poster}
        autoPlay={autoPlay}
        onEnded={onEnded}
      />
    )
  }

  if (program.audio_url) {
    return createElement('audio', {
      src: mediaUrl,
      controls: true,
      autoPlay,
      onEnded: () => onEnded?.(),
      style: { width: '100%' },
    })
  }

  return <OpenMediaFallback program={program} mediaUrl={mediaUrl} />
}

function NativeProgramMediaPlayer({
  program,
  mediaUrl,
  poster,
  autoPlay,
  onEnded,
}: {
  program: Program
  mediaUrl: string
  poster: string | null
  autoPlay: boolean
  onEnded?: () => void
}) {
  const ui = useAppUi()
  const [NativeVideoFile, setNativeVideoFile] = useState<React.ComponentType<{
    uri: string
    posterUri?: string | null
    autoPlay?: boolean
    onEnded?: () => void
  }> | null>(null)
  const [NativeAudioFile, setNativeAudioFile] = useState<
    React.ComponentType<{ uri: string; autoPlay?: boolean; onEnded?: () => void }> | null
  >(null)

  useEffect(() => {
    void import('~/lib/native/NativeMediaPlayers').then((module) => {
      setNativeVideoFile(() => module.NativeVideoFile)
      setNativeAudioFile(() => module.NativeAudioFile)
    })
  }, [])

  if (program.video_url && /\.(mp4|webm|m3u8)(\?|$)/i.test(program.video_url) && NativeVideoFile) {
    return (
      <NativeVideoFile
        uri={mediaUrl}
        posterUri={poster}
        autoPlay={autoPlay}
        onEnded={onEnded}
      />
    )
  }

  if (program.audio_url && NativeAudioFile) {
    return <NativeAudioFile uri={mediaUrl} autoPlay={autoPlay} onEnded={onEnded} />
  }

  if (!NativeVideoFile && !NativeAudioFile) {
    return (
      <YStack width="100%" aspectRatio={16 / 9} alignItems="center" justifyContent="center">
        <Icons.Radio size={28} color={ui.brand} />
      </YStack>
    )
  }

  return <OpenMediaFallback program={program} mediaUrl={mediaUrl} />
}

function OpenMediaFallback({ program, mediaUrl }: { program: Program; mediaUrl: string }) {
  const ui = useAppUi()

  return (
    <YStack
      width="100%"
      aspectRatio={16 / 9}
      borderRadius={12}
      backgroundColor={ui.surfaceMuted}
      alignItems="center"
      justifyContent="center"
      gap="$2"
      padding="$4"
    >
      <Icons.Play size={36} color={ui.brand} />
      <Button size="$3" onPress={() => void openUrl(mediaUrl)}>
        Open media
      </Button>
      <Text fontSize={13} color={ui.textSecondary} textAlign="center" numberOfLines={2}>
        {program.title}
      </Text>
    </YStack>
  )
}
