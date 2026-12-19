import type { ReactNode } from 'react'
import { YStack } from 'tamagui'
import { Text } from '~/components/ui/Text'

import { Button } from '~/components/ui/Button'
import { FeedPostSkeleton, ListSkeleton } from '~/components/ui/Skeleton'
import { isDeveloperErrorVisible, toUserFacingError } from '~/lib/errors/user-facing'
import { useAppUi } from '~/lib/theme/useAppUi'

type ScreenStateProps = {
  loading?: boolean
  error?: string | null
  empty?: boolean
  /** When true and data exists, show a non-blocking “saved results” hint. */
  showingCached?: boolean
  emptyTitle?: string
  emptyMessage?: string
  emptyActionLabel?: string
  onEmptyAction?: () => void
  errorTitle?: string
  onRetry?: () => void
  children?: ReactNode
  minHeight?: number | string
  /**
   * Fill the parent flex column (FlashList hosts). Leave false inside document
   * ScrollViews — `flex:1` there collapses content to a blank screen.
   */
  fill?: boolean
  /** First-paint placeholder while loading (defaults to feed skeleton). */
  loadingFallback?: ReactNode
  loadingVariant?: 'feed' | 'list'
}

/**
 * Consistent loading / empty / error chrome for list and detail screens.
 */
export function ScreenState({
  loading,
  error,
  empty,
  showingCached,
  emptyTitle = 'Nothing here yet',
  emptyMessage,
  emptyActionLabel,
  onEmptyAction,
  errorTitle = 'Couldn’t load this',
  onRetry,
  children,
  minHeight = 220,
  fill = false,
  loadingFallback,
  loadingVariant = 'feed',
}: ScreenStateProps) {
  const ui = useAppUi()

  if (loading) {
    return (
      <YStack
        width="100%"
        minHeight={minHeight}
        flex={fill ? 1 : undefined}
        accessibilityLabel="Loading"
        accessibilityRole="progressbar"
      >
        {loadingFallback ??
          (loadingVariant === 'list' ? <ListSkeleton rows={6} /> : <FeedPostSkeleton count={3} />)}
      </YStack>
    )
  }

  if (error && empty) {
    const showErrorDetail = isDeveloperErrorVisible()
    return (
      <YStack
        alignItems="center"
        justifyContent="center"
        paddingVertical="$8"
        paddingHorizontal="$4"
        gap="$3"
        minHeight={minHeight}
      >
        <Text fontSize={17} fontWeight="700" color={ui.text} textAlign="center">
          {errorTitle}
        </Text>
        <Text fontSize={14} color={ui.textMuted} textAlign="center" maxWidth={360}>
          {showErrorDetail ? error : toUserFacingError(error, 'Please try again.')}
        </Text>
        {onRetry ? (
          <Button
            size="$3"
            theme="active"
            borderRadius={999}
            onPress={onRetry}
            accessibilityLabel="Retry"
          >
            Try again
          </Button>
        ) : null}
      </YStack>
    )
  }

  if (empty) {
    return (
      <EmptyState
        title={emptyTitle}
        message={emptyMessage}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
        minHeight={minHeight}
      />
    )
  }

  return (
    <YStack
      flex={fill ? 1 : undefined}
      minHeight={fill ? 0 : undefined}
      gap="$2"
      width="100%"
      style={fill ? { minHeight: 0 } : undefined}
    >
      {showingCached ? (
        <Text
          fontSize={12}
          color={ui.textMuted}
          textAlign="center"
          accessibilityLiveRegion="polite"
        >
          Showing saved results
        </Text>
      ) : null}
      {error && onRetry ? (
        <YStack
          padding="$3"
          borderRadius="$4"
          backgroundColor={ui.surface}
          borderWidth={1}
          borderColor={ui.border}
          gap="$2"
          marginHorizontal="$2"
        >
          <Text fontSize={13} color={ui.textMuted}>
            {isDeveloperErrorVisible()
              ? `${error} — you can keep browsing saved results.`
              : `${toUserFacingError(error, 'Couldn’t refresh')} — you can keep browsing saved results.`}
          </Text>
          <Button size="$2" tone="ghost" onPress={onRetry} alignSelf="flex-start">
            Retry
          </Button>
        </YStack>
      ) : null}
      {children}
    </YStack>
  )
}

export function EmptyState({
  title,
  message,
  actionLabel,
  onAction,
  minHeight = 200,
  icon,
}: {
  title: string
  message?: string
  actionLabel?: string
  onAction?: () => void
  minHeight?: number | string
  icon?: ReactNode
}) {
  const ui = useAppUi()

  return (
    <YStack
      alignItems="center"
      justifyContent="center"
      paddingVertical="$8"
      paddingHorizontal="$4"
      gap="$3"
      minHeight={minHeight}
    >
      {icon}
      <Text fontSize={17} fontWeight="700" color={ui.text} textAlign="center">
        {title}
      </Text>
      {message ? (
        <Text
          fontSize={14}
          color={ui.textMuted}
          textAlign="center"
          maxWidth={360}
          lineHeight={22}
          letterSpacing={-0.12}
        >
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          size="$3"
          theme="active"
          borderRadius={999}
          onPress={onAction}
          accessibilityLabel={actionLabel}
          minHeight={44}
          minWidth={44}
        >
          {actionLabel}
        </Button>
      ) : null}
    </YStack>
  )
}
