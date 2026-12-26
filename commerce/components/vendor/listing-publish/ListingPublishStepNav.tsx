import {
  Icons,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import type { AppUiTokens } from '~/lib/theme/app-ui'

import {
  LISTING_PUBLISH_STEPS,
  type ListingPublishStepConfig,
  type ListingPublishStepId,
} from './listing-publish.constants'

function stepIcon(iconName: ListingPublishStepConfig['iconName'], color: string, size = 15) {
  switch (iconName) {
    case 'info':
      return <Icons.Info size={size} color={color} />
    case 'layers':
      return <Icons.Layers size={size} color={color} />
    case 'indian-rupee':
      return <Icons.IndianRupee size={size} color={color} />
    case 'tags':
      return <Icons.Tags size={size} color={color} />
    case 'image':
      return <Icons.Image size={size} color={color} />
    case 'search':
      return <Icons.Search size={size} color={color} />
    default:
      return <Icons.Circle size={size} color={color} />
  }
}

type ListingPublishStepNavProps = {
  ui: AppUiTokens
  activeStep: ListingPublishStepId
  onSelect: (step: ListingPublishStepId) => void
  isDesktop: boolean
  hiddenStepIds?: readonly ListingPublishStepId[]
}

export function ListingPublishStepNav({
  ui,
  activeStep,
  onSelect,
  isDesktop,
  hiddenStepIds,
}: ListingPublishStepNavProps) {
  const steps = LISTING_PUBLISH_STEPS.filter((step) => !hiddenStepIds?.includes(step.id))
  return (
    <XStack
      gap={isDesktop ? '$4' : '$3'}
      flexWrap="nowrap"
      overflow="scroll"
      paddingBottom="$1"
      borderBottomWidth={1}
      borderBottomColor={ui.borderSubtle}
    >
      {steps.map((step) => {
        const active = step.id === activeStep
        return (
          <XStack
            key={step.id}
            alignItems="center"
            gap={6}
            paddingBottom="$2.5"
            borderBottomWidth={active ? 2 : 0}
            borderBottomColor={active ? ui.brand : 'transparent'}
            cursor="pointer"
            opacity={active ? 1 : 0.72}
            flexShrink={0}
            onPress={() => onSelect(step.id)}
            hoverStyle={{ opacity: 1 }}
          >
            {stepIcon(step.iconName, active ? ui.brand : ui.textMuted)}
            <Text fontSize={13} fontWeight={active ? '800' : '600'} color={active ? ui.brand : ui.textSecondary}>
              {step.label}
            </Text>
          </XStack>
        )
      })}
    </XStack>
  )
}

type ListingPublishPageHeaderProps = {
  ui: AppUiTokens
  headline: string
  subtitle: string
}

export function ListingPublishPageHeader({ ui, headline, subtitle }: ListingPublishPageHeaderProps) {
  return (
    <YStack gap="$1.5" marginBottom="$2">
      <Text fontSize={28} fontWeight="800" color={ui.text} letterSpacing={-0.6} fontFamily="$heading">
        {headline}
      </Text>
      <Text fontSize={14} color={ui.textSecondary} lineHeight={21} width="100%">
        {subtitle}
      </Text>
    </YStack>
  )
}
