import { useEffect, useMemo, useState } from 'react'

import {
  commentSuggestionContextKey,
  filterCommentSuggestionChips,
  localCommentSuggestions,
  normalizeDraft,
  type CommentSuggestionContext,
} from '~/community/lib/comment-suggestions'
import {
  fetchWishGifs,
  mergeCommentWithGif,
  shouldShowWishGifs,
  wishGifSearchQuery,
} from '~/community/lib/comment-wish-gifs'
import type { GifResult } from '~/community/lib/giphy'
import { HorizontalScrollRow } from '~/components/layout'
import { Icons, Image, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { draftCommentWithAi, fetchCommentSuggestions } from '~/lib/ai'
import { useAppUi } from '~/lib/theme/useAppUi'
import { useSupabase } from '~/providers/SupabaseProvider'

type CommentSuggestionChipsProps = {
  context: CommentSuggestionContext
  onSelect: (text: string) => void
  disabled?: boolean
  /** Current comment box text — chips refresh against this; SHERPA expands or polishes it. */
  seedPrompt?: string
}

const AI_SUGGESTION_TIMEOUT_MS = 8000
const AI_DEBOUNCE_MS = 420
const GIF_DEBOUNCE_MS = 380
const aiSuggestionCache = new Map<string, string[]>()

function withSuggestionTimeout<T>(promise: Promise<T>, timeoutMs = AI_SUGGESTION_TIMEOUT_MS): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), timeoutMs)
    }),
  ])
}

/**
 * SHERPA comment assist — LinkedIn-style related chips (never concatenate the draft)
 * plus Facebook-style celebration GIFs when typing wishes.
 */
export function CommentSuggestionChips({
  context,
  onSelect,
  disabled,
  seedPrompt = '',
}: CommentSuggestionChipsProps) {
  const ui = useAppUi()
  const toast = useAppToast()
  const { user } = useSupabase()
  const draftText = normalizeDraft(seedPrompt).slice(0, 160)
  const contextKey = commentSuggestionContextKey({
    ...context,
    draftText: draftText || null,
  })
  const liveContext = useMemo(
    () => ({
      ...context,
      draftText: draftText || null,
    }),
    // Serialized key keeps referential churn from parent context objects stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [contextKey],
  )
  const localRows = useMemo(
    () => localCommentSuggestions(liveContext).slice(0, 4),
    [contextKey, liveContext],
  )
  const [suggestions, setSuggestions] = useState<string[]>(localRows)
  const [loadingAi, setLoadingAi] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [wishGifs, setWishGifs] = useState<GifResult[]>([])
  const [loadingGifs, setLoadingGifs] = useState(false)
  const seed = draftText
  const isReply = Boolean((liveContext.parentComment ?? '').trim())
  const hasDraft = seed.length >= 2
  const showWishGifs = shouldShowWishGifs({
    draftText: seed,
    postType: liveContext.postType,
    eventTitle: liveContext.eventTitle,
    celebrationTitle: liveContext.celebrationTitle,
    content: liveContext.content,
  })
  const gifQuery = showWishGifs
    ? wishGifSearchQuery({
        draftText: seed,
        postType: liveContext.postType,
        eventTitle: liveContext.eventTitle,
        celebrationTitle: liveContext.celebrationTitle,
        content: liveContext.content,
      })
    : ''

  useEffect(() => {
    setSuggestions(localRows)
  }, [contextKey, localRows])

  useEffect(() => {
    if (!user) {
      setSuggestions(localRows)
      setLoadingAi(false)
      return
    }

    // Cache only empty-draft top-level post suggestions.
    if (!isReply && !hasDraft) {
      const cached = aiSuggestionCache.get(contextKey)
      if (cached?.length) {
        setSuggestions(cached)
        setLoadingAi(false)
        return
      }
    }

    let cancelled = false
    setSuggestions(localRows)
    setLoadingAi(true)
    const timer = setTimeout(() => {
      void withSuggestionTimeout(fetchCommentSuggestions(liveContext), AI_SUGGESTION_TIMEOUT_MS)
        .then((rows) => {
          if (cancelled) return
          const next = filterCommentSuggestionChips(
            (rows ?? []).map((row) => row.trim()).filter(Boolean),
            seed,
          ).slice(0, 6)
          if (!next.length) return
          if (!isReply && !hasDraft) aiSuggestionCache.set(contextKey, next)
          setSuggestions(next)
        })
        .catch(() => {
          // Keep local starters visible.
        })
        .finally(() => {
          if (!cancelled) setLoadingAi(false)
        })
    }, hasDraft ? AI_DEBOUNCE_MS : 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [contextKey, hasDraft, isReply, liveContext, localRows, seed, user])

  useEffect(() => {
    if (!showWishGifs) {
      setWishGifs([])
      setLoadingGifs(false)
      return
    }
    let cancelled = false
    setLoadingGifs(true)
    const timer = setTimeout(() => {
      void fetchWishGifs(
        {
          draftText: seed,
          postType: liveContext.postType,
          eventTitle: liveContext.eventTitle,
          celebrationTitle: liveContext.celebrationTitle,
          content: liveContext.content,
        },
        8,
      )
        .then((rows) => {
          if (!cancelled) setWishGifs(rows)
        })
        .catch(() => {
          if (!cancelled) setWishGifs([])
        })
        .finally(() => {
          if (!cancelled) setLoadingGifs(false)
        })
    }, hasDraft ? GIF_DEBOUNCE_MS : 0)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    gifQuery,
    hasDraft,
    liveContext.celebrationTitle,
    liveContext.content,
    liveContext.eventTitle,
    liveContext.postType,
    seed,
    showWishGifs,
  ])

  async function writeWithSherpa() {
    if (drafting || disabled) return
    setDrafting(true)
    try {
      const result = await draftCommentWithAi({
        ...liveContext,
        prompt: seed || null,
      })
      const content = result.content.trim()
      if (!content) {
        toast.show(isReply ? 'Couldn’t draft this reply' : 'Couldn’t draft this comment', {
          tone: 'error',
          message: isReply
            ? 'SHERPA couldn’t write a reply. Try again.'
            : 'SHERPA couldn’t write a comment. Try again.',
        })
        return
      }
      onSelect(content)
      toast.show(isReply ? 'Reply ready' : 'Comment ready', {
        tone: 'success',
        message: seed
          ? isReply
            ? 'SHERPA polished your note into a reply.'
            : 'SHERPA polished your note into a comment.'
          : isReply
            ? 'SHERPA drafted a reply to this comment.'
            : 'SHERPA drafted a comment for this post.',
      })
    } catch (err) {
      toast.show(isReply ? 'Couldn’t draft this reply' : 'Couldn’t draft this comment', {
        tone: 'error',
        message:
          err instanceof Error && err.message.trim()
            ? err.message.trim()
            : isReply
              ? 'SHERPA couldn’t write a reply. Try again.'
              : 'SHERPA couldn’t write a comment. Try again.',
      })
    } finally {
      setDrafting(false)
    }
  }

  const chips = suggestions.length ? suggestions : localRows
  if (!chips.length && !user && !wishGifs.length) return null

  return (
    <YStack gap="$1.5">
      <XStack alignItems="center" gap="$2" paddingHorizontal="$0.5" flexWrap="wrap">
        <XStack
          alignItems="center"
          gap={6}
          cursor={drafting || disabled ? 'default' : 'pointer'}
          opacity={drafting || disabled ? 0.65 : 1}
          pressStyle={drafting || disabled ? undefined : { opacity: 0.85 }}
          onPress={() => {
            if (!drafting && !disabled) void writeWithSherpa()
          }}
          accessibilityRole="button"
          accessibilityLabel="Write with SHERPA"
          accessibilityState={{ disabled: drafting || Boolean(disabled) }}
        >
          {drafting ? (
            <Spinner size="small" color={ui.brand} />
          ) : (
            <Icons.Sparkles size={12} color={ui.brand} />
          )}
          <Text fontSize={12} fontWeight="700" color={ui.brand}>
            {drafting ? 'SHERPA is writing…' : 'Write with SHERPA'}
          </Text>
        </XStack>
        <Text fontSize={11} color={ui.textMuted}>
          {showWishGifs
            ? 'Add a celebration GIF'
            : hasDraft
              ? 'Related suggestions'
              : isReply
                ? 'Try a reply'
                : 'Try a comment'}
        </Text>
        {loadingAi || loadingGifs ? <Spinner size="small" /> : null}
      </XStack>

      {wishGifs.length ? (
        <HorizontalScrollRow gap="$2">
          {wishGifs.map((gif) => (
            <YStack
              key={gif.id}
              width={88}
              height={88}
              borderRadius={14}
              overflow="hidden"
              borderWidth={1}
              borderColor={ui.border}
              backgroundColor={ui.surface}
              cursor={disabled || drafting ? 'default' : 'pointer'}
              opacity={disabled || drafting ? 0.55 : 1}
              hoverStyle={disabled || drafting ? undefined : { borderColor: ui.brand }}
              pressStyle={disabled || drafting ? undefined : { scale: 0.96 }}
              onPress={() => {
                if (disabled || drafting) return
                onSelect(mergeCommentWithGif(seed, gif.url))
              }}
              accessibilityRole="button"
              accessibilityLabel={`Use celebration GIF: ${gif.title || 'GIF'}`}
            >
              <Image
                src={gif.previewUrl || gif.url}
                width="100%"
                height="100%"
                objectFit="cover"
                alt={gif.title || 'Celebration GIF'}
              />
            </YStack>
          ))}
        </HorizontalScrollRow>
      ) : null}

      {chips.length ? (
        <HorizontalScrollRow gap="$2">
          {chips.map((text) => (
            <Text
              key={text}
              onPress={() => {
                if (disabled || drafting) return
                onSelect(text)
              }}
              fontSize={13}
              lineHeight={18}
              fontWeight="500"
              color={ui.text}
              numberOfLines={2}
              maxWidth={260}
              paddingHorizontal="$3.5"
              paddingVertical="$2.5"
              borderRadius={999}
              borderWidth={1}
              borderColor={ui.border}
              backgroundColor={ui.surface}
              cursor={disabled || drafting ? 'default' : 'pointer'}
              opacity={disabled || drafting ? 0.55 : 1}
              hoverStyle={
                disabled || drafting ? undefined : { borderColor: ui.brand, backgroundColor: ui.chip }
              }
              accessibilityRole="button"
              accessibilityLabel={`Use suggestion: ${text}`}
            >
              {text}
            </Text>
          ))}
        </HorizontalScrollRow>
      ) : null}
    </YStack>
  )
}
