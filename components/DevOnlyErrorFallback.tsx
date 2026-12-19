import { Platform } from 'react-native'

import { Button, Text, YStack } from '~/components/ui'
import { isDeveloperErrorVisible, toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  title?: string
  message?: string | null
  onRetry: () => void
  minHeightWeb?: string
}

/**
 * Recovery chrome for error boundaries.
 * Always shows a friendly title, recovery copy, and Try again.
 * __DEV__ may include the mapped diagnostic message.
 */
export function DevOnlyErrorFallback({
  title = 'Something went wrong',
  message,
  onRetry,
  minHeightWeb = '60vh',
}: Props) {
  const showDev = isDeveloperErrorVisible()
  const friendly =
    message && message.trim()
      ? showDev
        ? message
        : toUserFacingError(message, 'Please try again.')
      : 'Please try again, or head home to keep browsing.'

  return (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding="$6"
      gap="$4"
      backgroundColor="$background"
      minHeight={Platform.OS === 'web' ? minHeightWeb : undefined}
    >
      <Text fontSize={20} fontWeight="700" textAlign="center">
        {showDev ? title : title.replace(/\s*\(dev\)\s*$/i, '') || 'Something went wrong'}
      </Text>
      <Text fontSize={14} color="$color10" textAlign="center" maxWidth={420} lineHeight={22}>
        {friendly}
      </Text>
      <Button size="$4" theme="active" borderRadius={999} onPress={onRetry}>
        Try again
      </Button>
    </YStack>
  )
}
