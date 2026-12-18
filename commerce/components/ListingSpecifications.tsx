import { Separator, Text, XStack, YStack } from '~/components/ui'
import type { ListingSpecification } from '~/lib/listing-detail'
import { radius } from '~/config/tokens'
import { useAppUi } from '~/lib/theme/useAppUi'

import { SectionTitle } from '~/commerce/components/SectionTitle'

type ListingSpecificationsProps = {
  specifications: ListingSpecification[]
  showTitle?: boolean
}

export function ListingSpecifications({
  specifications,
  showTitle = true,
}: ListingSpecificationsProps) {
  const ui = useAppUi()

  if (!specifications.length) return null

  return (
    <YStack gap="$3" width="100%">
      {showTitle ? <SectionTitle title="Specification" /> : null}
      <YStack
        width="100%"
        borderWidth={1}
        borderColor={ui.borderSubtle}
        borderRadius={radius.card}
        overflow="hidden"
        backgroundColor={ui.surface}
      >
        {specifications.map((spec, index) => (
          <YStack key={`${spec.label}-${spec.value}`}>
            <XStack
              width="100%"
              gap="$4"
              paddingHorizontal="$4"
              paddingVertical="$3"
              alignItems="flex-start"
            >
              <Text
                width="38%"
                maxWidth={220}
                fontSize={14}
                color={ui.textSecondary}
                fontWeight="500"
                flexShrink={0}
                lineHeight={22}
                letterSpacing={-0.1}
              >
                {spec.label}
              </Text>
              <Text
                flex={1}
                fontSize={14}
                color={ui.text}
                lineHeight={22}
                fontWeight="500"
                letterSpacing={-0.1}
              >
                {spec.value}
              </Text>
            </XStack>
            {index < specifications.length - 1 ? <Separator borderColor={ui.panelBorder} /> : null}
          </YStack>
        ))}
      </YStack>
    </YStack>
  )
}