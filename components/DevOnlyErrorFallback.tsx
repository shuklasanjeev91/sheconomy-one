import { Platform } from 'react-native'

import { Button, Text, YStack } from '~/components/ui'
import { isDeveloperErrorVisible } from '~/lib/errors/user-facing'

type Props = {
  title?: string
  message?: string | null
  onRetry: () => void
  minHeightWeb?: string
}

/**
 * Recovery chrome for error boundaries.
 * Production: silent "Try again" only.
 * __DEV__: title + message for debugging.
 */
export function DevOnlyErrorFallback({
  title = 'Something went wrong (dev)',
  message,
  onRetry,
  minHeightWeb = '60vh',
}: Props) {
  const showDev = isDeveloperErrorVisible()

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
      {showDev ? (
        <>
          <Text fontSize={20} fontWeight="700" textAlign="center">
            {title}
          </Text>
          {message ? (
            <Text fontSize={14} color="$color10" textAlign="center" maxWidth={420} lineHeight={22}>
              {message}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button size="$4" theme="active" borderRadius={999} onPress={onRetry}>
        Try again
      </Button>
    </YStack>
  )
}
