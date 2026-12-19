import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Platform } from 'react-native'

import { CommentSuggestionChips } from '~/community/components/CommentSuggestionChips'
import { MentionInput } from '~/community/components/MentionInput'
import { ProfileConnectButton } from '~/community/components/ProfileConnectButton'
import { ProfileLink } from '~/community/components/ProfileLink'
import { PostContentText } from '~/community/components/PostContentText'
import { ReactionPicker } from '~/community/components/ReactionPicker'
import type { CommentSuggestionContext } from '~/community/lib/comment-suggestions'
import {
  extractCommentGifUrls,
  stripCommentGifUrls,
} from '~/community/lib/comment-wish-gifs'
import { REACTION_TYPES, type ReactionType } from '~/community/lib/constants'
import type { PostComment } from '~/community/lib/post-engagement'
import { BRAND_BLUE } from '~/community/lib/constants'
import { EmojiPickerSheet } from '~/components/emoji/EmojiPickerSheet'
import { isReactionStickerValue } from '~/lib/emoji/reaction-stickers'
import {
  Avatar,
  Button,
  Icons,
  Image,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui'
import { useAppUi } from '~/lib/theme/useAppUi'

function formatCommentTime(value: string, nowMs: number | null) {
  const date = new Date(value)
  if (nowMs == null) {
    return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
  }
  const diff = nowMs - date.getTime()
  const minutes = Math.floor(diff / (1000 * 60))
  if (minutes < 60) return `${Math.max(minutes, 1)}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
}

type PostCommentsProps = {
  comments: PostComment[]
  isLoading: boolean
  isAuthenticated: boolean
  currentUserId: string | null
  /** Post authors moderate their own post, so they can delete any comment on it. */
  canModerate?: boolean
  commentDraft: string
  isCommenting: boolean
  onDraftChange: (value: string) => void
  onSubmit: (encoded?: string) => void
  onLikeComment: (commentId: string, reactionType?: ReactionType) => void
  onEditComment: (commentId: string, content: string) => Promise<{ error?: string | null } | unknown>
  onDeleteComment: (commentId: string) => Promise<{ error?: string | null } | unknown>
  onReply: (parentCommentId: string, encoded: string) => Promise<unknown> | void
  /** When set, show AI/local comment starters. */
  suggestionContext?: CommentSuggestionContext
}

export function PostComments({
  comments,
  isLoading,
  isAuthenticated,
  currentUserId,
  canModerate = false,
  commentDraft,
  isCommenting,
  onDraftChange,
  onSubmit,
  onLikeComment,
  onEditComment,
  onDeleteComment,
  onReply,
  suggestionContext,
}: PostCommentsProps) {
  const ui = useAppUi()
  const encodedRef = useRef('')

  const { topLevel, repliesByParent } = useMemo(() => {
    const top: PostComment[] = []
    const byParent = new Map<string, PostComment[]>()
    for (const comment of comments) {
      if (comment.parentCommentId) {
        const list = byParent.get(comment.parentCommentId) ?? []
        list.push(comment)
        byParent.set(comment.parentCommentId, list)
      } else {
        top.push(comment)
      }
    }
    return { topLevel: top, repliesByParent: byParent }
  }, [comments])

  /** Recent top-level comments for LinkedIn-style thread-aware SHERPA chips. */
  const threadSnippets = useMemo(
    () =>
      topLevel.slice(0, 5).map((comment) => ({
        authorName: comment.authorName,
        content: comment.content,
      })),
    [topLevel],
  )

  const postSuggestionContext = useMemo(
    () => ({
      ...(suggestionContext ?? {}),
      existingComments: threadSnippets,
    }),
    [suggestionContext, threadSnippets],
  )

  return (
    <YStack
      paddingHorizontal="$3"
      paddingBottom="$3"
      gap="$3"
      borderTopWidth={1}
      borderTopColor={ui.borderSubtle}
      backgroundColor={ui.surfaceMuted}
    >
      {isLoading ? (
        <YStack alignItems="center" paddingVertical="$3">
          <Spinner size="small" />
        </YStack>
      ) : topLevel.length === 0 ? (
        <Text fontSize={13} color={ui.textMuted} textAlign="center" paddingVertical="$3">
          No comments yet. Start the conversation.
        </Text>
      ) : (
        <YStack gap="$3">
          {topLevel.map((comment) => (
            <CommentThread
              key={comment.id}
              comment={comment}
              replies={repliesByParent.get(comment.id) ?? []}
              isAuthenticated={isAuthenticated}
              currentUserId={currentUserId}
              canModerate={canModerate}
              suggestionContext={postSuggestionContext}
              onLikeComment={onLikeComment}
              onEditComment={onEditComment}
              onDeleteComment={onDeleteComment}
              onReply={onReply}
            />
          ))}
        </YStack>
      )}

      {isAuthenticated ? (
        <YStack gap="$2">
          <CommentSuggestionChips
            context={postSuggestionContext}
            seedPrompt={commentDraft}
            disabled={isCommenting}
            onSelect={(text) => {
              // MentionInput's encoded value is held separately. Keep it in
              // sync when a suggestion replaces the visible controlled value.
              encodedRef.current = text
              onDraftChange(text)
            }}
          />
          <CommentDraftRow
            value={commentDraft}
            placeholder="Add a comment…"
            disabled={isCommenting}
            sending={isCommenting}
            onChangeText={(text) => {
              encodedRef.current = text
              onDraftChange(text)
            }}
            onEncodedChange={(encoded) => {
              encodedRef.current = encoded
            }}
            onInsertEmoji={(emoji) => {
              const next = `${commentDraft}${emoji}`
              encodedRef.current = `${encodedRef.current || commentDraft}${emoji}`
              onDraftChange(next)
            }}
            onSubmit={() => onSubmit(encodedRef.current || commentDraft)}
          />
        </YStack>
      ) : (
        <Text fontSize={13} color={ui.textMuted} textAlign="center">
          Sign in to join the conversation
        </Text>
      )}
    </YStack>
  )
}

function CommentThread({
  comment,
  replies,
  isAuthenticated,
  currentUserId,
  canModerate,
  suggestionContext,
  onLikeComment,
  onEditComment,
  onDeleteComment,
  onReply,
}: {
  comment: PostComment
  replies: PostComment[]
  isAuthenticated: boolean
  currentUserId: string | null
  canModerate: boolean
  suggestionContext?: CommentSuggestionContext
  onLikeComment: (commentId: string, reactionType?: ReactionType) => void
  onEditComment: (commentId: string, content: string) => Promise<{ error?: string | null } | unknown>
  onDeleteComment: (commentId: string) => Promise<{ error?: string | null } | unknown>
  onReply: (parentCommentId: string, encoded: string) => Promise<unknown> | void
}) {
  const ui = useAppUi()
  const [showReplies, setShowReplies] = useState(false)
  const [replyOpen, setReplyOpen] = useState(false)
  const [replyDraft, setReplyDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const replyEncodedRef = useRef('')

  function openReply(mentionName?: string) {
    if (!isAuthenticated) {
      // Let the parent surface the auth prompt via the like/reply handlers.
      onReply(comment.id, '')
      return
    }
    const seed = mentionName ? `@${mentionName} ` : ''
    setReplyDraft(seed)
    replyEncodedRef.current = seed
    setReplyOpen(true)
    setShowReplies(true)
  }

  async function submitReply() {
    const body = (replyEncodedRef.current || replyDraft).trim()
    if (!body) return
    setIsSending(true)
    await onReply(comment.id, body)
    setIsSending(false)
    setReplyDraft('')
    replyEncodedRef.current = ''
    setReplyOpen(false)
  }

  return (
    <YStack gap="$2">
      <CommentRow
        comment={comment}
        canEdit={comment.userId === currentUserId}
        canDelete={canModerate || comment.userId === currentUserId}
        onLike={(reactionType) => onLikeComment(comment.id, reactionType)}
        onEdit={(content) => onEditComment(comment.id, content)}
        onDelete={() => onDeleteComment(comment.id)}
        onReply={() => openReply()}
      />

      {replies.length > 0 ? (
        <YStack paddingLeft={40} gap="$2">
          {!showReplies ? (
            <XStack
              alignItems="center"
              gap="$1.5"
              cursor="pointer"
              onPress={() => setShowReplies(true)}
            >
              <Icons.CornerDownRight size={14} color={ui.textMuted} />
              <Text fontSize={12} fontWeight="600" color={ui.textMuted}>
                View {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
              </Text>
            </XStack>
          ) : (
            <>
              {replies.map((reply) => (
                <CommentRow
                  key={reply.id}
                  comment={reply}
                  isReply
                  canEdit={reply.userId === currentUserId}
                  canDelete={canModerate || reply.userId === currentUserId}
                  onLike={(reactionType) => onLikeComment(reply.id, reactionType)}
                  onEdit={(content) => onEditComment(reply.id, content)}
                  onDelete={() => onDeleteComment(reply.id)}
                  onReply={() => openReply(reply.authorName)}
                />
              ))}
              <XStack
                alignItems="center"
                gap="$1.5"
                cursor="pointer"
                onPress={() => setShowReplies(false)}
              >
                <Icons.ChevronUp size={14} color={ui.textMuted} />
                <Text fontSize={12} fontWeight="600" color={ui.textMuted}>
                  Hide replies
                </Text>
              </XStack>
            </>
          )}
        </YStack>
      ) : null}

      {replyOpen && isAuthenticated ? (
        <YStack paddingLeft={40} gap="$2">
          <CommentSuggestionChips
            context={{
              ...(suggestionContext ?? {}),
              postAuthorName: suggestionContext?.postAuthorName ?? suggestionContext?.authorName,
              parentComment: comment.content,
              authorName: comment.authorName,
              existingComments: [
                { authorName: comment.authorName, content: comment.content },
                ...replies.slice(0, 4).map((reply) => ({
                  authorName: reply.authorName,
                  content: reply.content,
                })),
              ],
            }}
            seedPrompt={replyDraft}
            disabled={isSending}
            onSelect={(text) => {
              replyEncodedRef.current = text
              setReplyDraft(text)
            }}
          />
          <CommentDraftRow
            value={replyDraft}
            placeholder={`Reply to ${comment.authorName}…`}
            disabled={isSending}
            sending={isSending}
            autoFocus
            onChangeText={(text) => {
              replyEncodedRef.current = text
              setReplyDraft(text)
            }}
            onEncodedChange={(encoded) => {
              replyEncodedRef.current = encoded
            }}
            onInsertEmoji={(emoji) => {
              const next = `${replyDraft}${emoji}`
              replyEncodedRef.current = `${replyEncodedRef.current || replyDraft}${emoji}`
              setReplyDraft(next)
            }}
            onSubmit={submitReply}
          />
        </YStack>
      ) : null}
    </YStack>
  )
}

function CommentRow({
  comment,
  isReply = false,
  canEdit,
  canDelete,
  onLike,
  onEdit,
  onDelete,
  onReply,
}: {
  comment: PostComment
  isReply?: boolean
  canEdit: boolean
  canDelete: boolean
  onLike: (reactionType?: ReactionType) => void
  onEdit: (content: string) => Promise<unknown>
  onDelete: () => Promise<unknown>
  onReply: () => void
}) {
  const ui = useAppUi()
  const [nowMs, setNowMs] = useState<number | null>(null)
  useEffect(() => {
    setNowMs(Date.now())
  }, [])
  const [editOpen, setEditOpen] = useState(false)
  const [editDraft, setEditDraft] = useState(comment.content)
  const [isEditing, setIsEditing] = useState(false)
  const editEncodedRef = useRef(comment.content)
  const [isDeleting, setIsDeleting] = useState(false)
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false)
  const myReaction = REACTION_TYPES.find((reaction) => reaction.type === comment.myReactionType)
  const reactionLabel = myReaction?.label ?? 'Like'

  async function submitEdit() {
    const body = (editEncodedRef.current || editDraft).trim()
    if (!body || isEditing) return
    setIsEditing(true)
    const result = (await onEdit(body)) as { error?: string | null } | undefined
    setIsEditing(false)
    if (result?.error) return
    setEditOpen(false)
  }

  function cancelEdit() {
    setEditDraft(comment.content)
    editEncodedRef.current = comment.content
    setEditOpen(false)
  }

  function confirmDelete() {
    const remove = async () => {
      setIsDeleting(true)
      await onDelete()
      setIsDeleting(false)
    }

    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Delete this comment? This cannot be undone.')) void remove()
      return
    }
    Alert.alert('Delete comment?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove() },
    ])
  }

  return (
    <XStack gap="$2" alignItems="flex-start">
      <ProfileLink userId={comment.userId}>
        <Avatar
          name={comment.authorName}
          src={comment.authorAvatar ?? undefined}
          size={isReply ? '$2' : '$3'}
          cursor="pointer"
        />
      </ProfileLink>
      <YStack flex={1} minWidth={0} gap={4}>
        <YStack
          backgroundColor={ui.surface}
          borderRadius={12}
          paddingHorizontal="$3"
          paddingVertical="$2"
          gap={2}
        >
          <XStack alignItems="center" justifyContent="space-between" gap="$2" minWidth={0}>
            <ProfileLink userId={comment.userId}>
              <Text
                flexShrink={1}
                minWidth={0}
                fontSize={13}
                fontWeight="600"
                color={ui.text}
                cursor="pointer"
                numberOfLines={1}
              >
                {comment.authorName}
              </Text>
            </ProfileLink>
            {!canEdit ? (
              <ProfileConnectButton targetUserId={comment.userId} size="sm" />
            ) : null}
          </XStack>
          {comment.authorHeadline ? (
            <Text fontSize={11} color={ui.textMuted} numberOfLines={1}>
              {comment.authorHeadline}
            </Text>
          ) : null}
          {editOpen ? (
            <YStack gap="$2">
              <MentionInput
                value={editDraft}
                onChangeText={(text) => {
                  editEncodedRef.current = text
                  setEditDraft(text)
                }}
                onEncodedChange={(encoded) => {
                  editEncodedRef.current = encoded
                }}
                multiline
                autoFocus
                minHeight={64}
                backgroundColor={ui.surface}
                placeholder="Edit comment…"
              />
              <XStack gap="$2" justifyContent="flex-end">
                <Button size="$2" tone="outline" disabled={isEditing} onPress={cancelEdit}>
                  Cancel
                </Button>
                <Button
                  size="$2"
                  tone="primary"
                  disabled={!editDraft.trim() || isEditing}
                  icon={isEditing ? <Spinner size="small" color="white" /> : undefined}
                  onPress={() => void submitEdit()}
                >
                  {isEditing ? 'Saving…' : 'Save'}
                </Button>
              </XStack>
            </YStack>
          ) : (
            <CommentBody content={comment.content} />
          )}
        </YStack>

        {comment.likeCount > 0 ? (
          <XStack gap="$1.5" paddingLeft="$2" alignItems="center" flexWrap="wrap">
            {REACTION_TYPES.filter((reaction) => (comment.reactionCounts[reaction.type] ?? 0) > 0).map(
              (reaction) => (
                <XStack
                  key={reaction.type}
                  alignItems="center"
                  gap={3}
                  paddingHorizontal={7}
                  height={22}
                  borderRadius={999}
                  backgroundColor={ui.surface}
                  borderWidth={1}
                  borderColor={comment.myReactionType === reaction.type ? BRAND_BLUE : ui.borderSubtle}
                >
                  <Text fontSize={12}>{reaction.emoji}</Text>
                  <Text fontSize={11} fontWeight="700" color={ui.textMuted}>
                    {comment.reactionCounts[reaction.type]}
                  </Text>
                </XStack>
              ),
            )}
          </XStack>
        ) : null}

        <XStack gap="$3" paddingLeft="$2" alignItems="center" flexWrap="wrap">
          <Text
            fontSize={12}
            fontWeight="700"
            color={comment.likedByMe ? BRAND_BLUE : ui.textMuted}
            cursor="pointer"
            onPress={() => onLike('like')}
          >
            {myReaction ? `${myReaction.emoji} ${reactionLabel}` : 'Like'}
          </Text>
          <YStack position="relative">
            <Text
              fontSize={12}
              fontWeight="600"
              color={ui.textMuted}
              cursor="pointer"
              onPress={() => setReactionPickerOpen((open) => !open)}
            >
              More
            </Text>
            <ReactionPicker
              visible={reactionPickerOpen}
              onClose={() => setReactionPickerOpen(false)}
              onSelect={(type) => {
                setReactionPickerOpen(false)
                onLike(type)
              }}
            />
          </YStack>
          <Text
            fontSize={12}
            fontWeight="600"
            color={ui.textMuted}
            cursor="pointer"
            onPress={onReply}
          >
            Reply
          </Text>
          {canEdit ? (
            <Text
              fontSize={12}
              fontWeight="600"
              color={ui.textMuted}
              cursor="pointer"
              onPress={() => {
                setEditDraft(comment.content)
                editEncodedRef.current = comment.content
                setEditOpen(true)
              }}
            >
              Edit
            </Text>
          ) : null}
          {canDelete ? (
            <Text
              fontSize={12}
              fontWeight="600"
              color={ui.danger}
              cursor="pointer"
              opacity={isDeleting ? 0.5 : 1}
              onPress={() => !isDeleting && confirmDelete()}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </Text>
          ) : null}
          <Text fontSize={12} color={ui.textMuted}>
            {formatCommentTime(comment.createdAt, nowMs)}
          </Text>
        </XStack>
      </YStack>
    </XStack>
  )
}

function CommentBody({ content }: { content: string }) {
  const ui = useAppUi()
  const text = stripCommentGifUrls(content)
  const gifs = extractCommentGifUrls(content)
  return (
    <YStack gap="$2">
      {text ? (
        <PostContentText content={text} collapsible={false} fontSize={14} lineHeight={20} />
      ) : null}
      {gifs.map((url) => (
        <YStack
          key={url}
          maxWidth={220}
          borderRadius={12}
          overflow="hidden"
          borderWidth={1}
          borderColor={ui.border}
        >
          <Image src={url} width="100%" aspectRatio={1} objectFit="cover" alt="Celebration GIF" />
        </YStack>
      ))}
    </YStack>
  )
}

function CommentDraftRow({
  value,
  placeholder,
  disabled,
  sending,
  autoFocus,
  onChangeText,
  onEncodedChange,
  onInsertEmoji,
  onSubmit,
}: {
  value: string
  placeholder: string
  disabled: boolean
  sending: boolean
  autoFocus?: boolean
  onChangeText: (text: string) => void
  onEncodedChange: (encoded: string) => void
  onInsertEmoji: (emoji: string) => void
  onSubmit: () => void
}) {
  const ui = useAppUi()
  const [emojiOpen, setEmojiOpen] = useState(false)
  const visibleValue = stripCommentGifUrls(value)
  const draftGifs = extractCommentGifUrls(value)
  const canSend = value.trim().length > 0 && !disabled

  return (
    <>
      {draftGifs.length ? (
        <HorizontalGifPreview
          urls={draftGifs}
          onClear={() => {
            const next = stripCommentGifUrls(value)
            onEncodedChange(next)
            onChangeText(next)
          }}
        />
      ) : null}
      <XStack gap="$2" alignItems="center" width="100%">
        <XStack
          flex={1}
          alignItems="center"
          minHeight={44}
          // Native embedded fields drop their own horizontal padding.
          paddingLeft={Platform.OS === 'web' ? 2 : 16}
          paddingRight={2}
          borderRadius={999}
          backgroundColor={ui.surface}
          borderWidth={1}
          borderColor={ui.borderSubtle}
        >
          <MentionInput
            flex={1}
            value={visibleValue}
            onChangeText={(text) => {
              // Keep any attached celebration GIFs while the member edits the note.
              const next =
                draftGifs.length > 0 ? `${text.trim()}\n${draftGifs.join('\n')}`.trim() : text
              onChangeText(next)
            }}
            onEncodedChange={(encoded) => {
              const next =
                draftGifs.length > 0
                  ? `${stripCommentGifUrls(encoded)}\n${draftGifs.join('\n')}`.trim()
                  : encoded
              onEncodedChange(next)
            }}
            placeholder={placeholder}
            suggestionsPlacement="top"
            borderWidth={0}
            borderRadius={999}
            backgroundColor="transparent"
            autoFocus={autoFocus}
            onSubmitEditing={onSubmit}
          />
          <XStack
            onPress={disabled ? undefined : () => setEmojiOpen(true)}
            cursor={disabled ? 'default' : 'pointer'}
            width={36}
            height={36}
            borderRadius={999}
            alignItems="center"
            justifyContent="center"
            opacity={disabled ? 0.5 : 1}
            hoverStyle={disabled ? undefined : { backgroundColor: ui.surfaceHover }}
            pressStyle={disabled ? undefined : { scale: 0.92 }}
            animation="quick"
            accessibilityLabel="Emoji"
            aria-label="Emoji"
          >
            <Icons.Smile size={20} color={ui.textMuted} />
          </XStack>
        </XStack>
        <Button
          size="$3"
          backgroundColor={canSend ? BRAND_BLUE : ui.chip}
          color={canSend ? 'white' : ui.textMuted}
          borderRadius={999}
          disabled={!canSend}
          onPress={onSubmit}
          icon={sending ? <Spinner size="small" color="white" /> : <Icons.Send size={16} color="white" />}
        />
      </XStack>
      <EmojiPickerSheet
        open={emojiOpen}
        onOpenChange={setEmojiOpen}
        title="Emoji"
        onPick={(emoji) => {
          if (isReactionStickerValue(emoji)) return
          onInsertEmoji(emoji)
        }}
      />
    </>
  )
}

function HorizontalGifPreview({
  urls,
  onClear,
}: {
  urls: string[]
  onClear: () => void
}) {
  const ui = useAppUi()
  return (
    <XStack gap="$2" alignItems="center" flexWrap="wrap">
      {urls.map((url) => (
        <YStack
          key={url}
          width={72}
          height={72}
          borderRadius={12}
          overflow="hidden"
          borderWidth={1}
          borderColor={ui.border}
        >
          <Image src={url} width="100%" height="100%" objectFit="cover" alt="Attached GIF" />
        </YStack>
      ))}
      <Text
        fontSize={12}
        fontWeight="600"
        color={ui.brand}
        cursor="pointer"
        onPress={onClear}
        accessibilityRole="button"
        accessibilityLabel="Remove celebration GIF"
      >
        Remove GIF
      </Text>
    </XStack>
  )
}
