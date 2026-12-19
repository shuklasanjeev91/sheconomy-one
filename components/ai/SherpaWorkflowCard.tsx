import { Button, Input, Text, TextArea, XStack, YStack } from '~/components/ui'
import { radius } from '~/config/tokens'
import type { SherpaListingPreview, SherpaPreview, SherpaWorkflow } from '~/lib/ai/workflows'
import { useAppUi } from '~/lib/theme/useAppUi'

export function SherpaWorkflowCard({
  workflow,
  busy,
  onConfirm,
  onCancel,
  onPreviewChange,
}: {
  workflow: SherpaWorkflow
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
  onPreviewChange?: (preview: SherpaPreview) => void
}) {
  const ui = useAppUi()
  const preview = workflow.preview
  const waitingApproval = workflow.state === 'WAITING_FOR_APPROVAL'
  const waitingInput = workflow.state === 'WAITING_FOR_INPUT'
  const cancellable = waitingApproval || waitingInput
  const editableListing = preview?.kind === 'listing' && (waitingApproval || waitingInput)

  function patchListing(patch: Partial<SherpaListingPreview>) {
    if (preview?.kind !== 'listing') return
    onPreviewChange?.({ ...preview, ...patch })
  }

  return (
    <YStack
      gap="$2"
      padding="$3"
      borderRadius={12}
      borderWidth={1}
      borderColor={ui.borderSubtle}
      backgroundColor={ui.surface}
    >
      <Text fontSize={12} fontWeight="700" color={ui.textMuted}>
        {workflow.state.replaceAll('_', ' ')}
      </Text>

      {preview?.kind === 'shop' ? (
        <YStack gap="$2">
          <Text fontSize={16} fontWeight="700" color={ui.text}>
            {preview.name}
          </Text>
          <Text fontSize={13} color={ui.textMuted} lineHeight={18}>
            {preview.description || 'Description will stay as you wrote it.'}
          </Text>
          <Text fontSize={12} color={ui.textMuted}>
            {`Currency ${preview.currency}${
              preview.categories.length ? ` · ${preview.categories.join(', ')}` : ''
            } · Draft until you confirm`}
          </Text>
          {preview.nameAvailable === false ? (
            <Text fontSize={12} color={ui.danger}>
              That shop name is already taken. Cancel and try another name.
            </Text>
          ) : null}
          <YStack gap={4}>
            {preview.checklist.map((item) => (
              <Text key={item.id} fontSize={12} color={ui.text}>
                {`${item.done ? '✓' : '○'} ${item.label}`}
              </Text>
            ))}
          </YStack>
        </YStack>
      ) : null}

      {preview?.kind === 'listing' ? (
        <YStack gap="$2">
          {editableListing ? (
            <>
              <Input
                value={preview.title}
                onChangeText={(title) => patchListing({ title })}
                placeholder="Listing title"
              />
              <TextArea
                value={preview.description}
                onChangeText={(description) => patchListing({ description })}
                placeholder="Listing description"
                minHeight={88}
              />
            </>
          ) : (
            <>
              <Text fontSize={16} fontWeight="700" color={ui.text}>
                {preview.title}
              </Text>
              <Text fontSize={13} color={ui.textMuted} lineHeight={18}>
                {preview.description}
              </Text>
            </>
          )}
          <Text fontSize={12} color={ui.textMuted}>
            {`Verified: ${preview.verifiedFields.join(', ') || 'none'}`}
          </Text>
          {preview.inferredFields.length ? (
            <Text fontSize={12} color={ui.textMuted}>
              {`Suggested, please check: ${preview.inferredFields.join(', ')}`}
            </Text>
          ) : null}
          <Text fontSize={12} color={ui.textMuted}>
            Saves as a draft. Publishing stays on the listing screen.
          </Text>
        </YStack>
      ) : null}

      {preview?.kind === 'generic' ? (
        <YStack gap="$1">
          <Text fontSize={15} fontWeight="700" color={ui.text}>
            {preview.title}
          </Text>
          <Text fontSize={13} color={ui.textMuted}>
            {preview.body}
          </Text>
        </YStack>
      ) : null}

      {workflow.error ? (
        <Text fontSize={13} color={ui.danger}>
          {workflow.error}
        </Text>
      ) : null}

      {workflow.state === 'COMPLETED' ? (
        <Text fontSize={13} color={ui.text}>
          Saved and checked.
        </Text>
      ) : null}

      {workflow.state === 'CANCELLED' ? (
        <Text fontSize={13} color={ui.textMuted}>
          Cancelled. Nothing was saved.
        </Text>
      ) : null}

      {cancellable ? (
        <XStack gap="$2">
          {waitingApproval ? (
            <Button
              tone="primary"
              size="$3"
              borderRadius={radius.pill}
              disabled={Boolean(busy || (preview?.kind === 'shop' && preview.nameAvailable === false))}
              onPress={onConfirm}
            >
              Confirm
            </Button>
          ) : null}
          <Button tone="outline" size="$3" borderRadius={radius.pill} disabled={busy} onPress={onCancel}>
            Cancel
          </Button>
        </XStack>
      ) : null}
    </YStack>
  )
}
