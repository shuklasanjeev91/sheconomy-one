import { Text, XStack, YStack } from '~/components/ui'
import type { AppUiTokens } from '~/lib/theme/app-ui'

type CatalogSyncInstructionsProps = {
  ui: AppUiTokens
  title: string
  steps: string[]
  notes?: string[]
}

/** Numbered how-to block shown above connect forms. */
export function CatalogSyncInstructions({
  ui,
  title,
  steps,
  notes,
}: CatalogSyncInstructionsProps) {
  return (
    <YStack
      gap="$3"
      padding="$3"
      borderRadius={16}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surfaceMuted}
    >
      <Text fontSize={14} fontWeight="800" color={ui.text}>
        {title}
      </Text>
      <YStack gap="$2.5">
        {steps.map((step, index) => (
          <XStack key={step} gap="$2.5" alignItems="flex-start">
            <YStack
              width={24}
              height={24}
              borderRadius={999}
              alignItems="center"
              justifyContent="center"
              backgroundColor={ui.roseSurface}
              flexShrink={0}
              marginTop={1}
            >
              <Text fontSize={12} fontWeight="800" color={ui.brand}>
                {index + 1}
              </Text>
            </YStack>
            <Text fontSize={13} color={ui.textSecondary} lineHeight={19} flex={1}>
              {step}
            </Text>
          </XStack>
        ))}
      </YStack>
      {notes?.length ? (
        <YStack gap="$1.5" paddingTop="$1">
          {notes.map((note) => (
            <Text key={note} fontSize={12} color={ui.textMuted} lineHeight={17}>
              • {note}
            </Text>
          ))}
        </YStack>
      ) : null}
    </YStack>
  )
}
