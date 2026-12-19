import { useState, type ReactNode } from 'react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Icons,
  Text,
  XStack,
  YStack,
} from '~/components/ui'
import { SeeMoreCollapse } from '~/commerce/components/SeeMoreCollapse'
import { useAppUi } from '~/lib/theme/useAppUi'

export type ListingPdpAccordionSection = {
  id: string
  title: string
  content: ReactNode
  /** Override collapsed height for this section’s See more. */
  collapsedHeight?: number
}

type ListingPdpAccordionsProps = {
  sections: ListingPdpAccordionSection[]
  /** Section open by default (Description). */
  defaultValue?: string
}

/**
 * Marketplace PDP accordions — Description, Specification, etc.
 * Every open section body uses See more / See less.
 */
export function ListingPdpAccordions({
  sections,
  defaultValue,
}: ListingPdpAccordionsProps) {
  const ui = useAppUi()
  const initial = defaultValue ?? sections[0]?.id ?? ''
  const [value, setValue] = useState(initial)

  if (!sections.length) return null

  return (
    <Accordion
      type="single"
      collapsible
      value={value}
      onValueChange={(next) => setValue(typeof next === 'string' ? next : '')}
      width="100%"
      gap={0}
      paddingHorizontal="$4"
      paddingTop="$1"
      paddingBottom="$2"
    >
      {sections.map((section, index) => {
        const isOpen = value === section.id
        return (
          <AccordionItem
            key={section.id}
            value={section.id}
            borderWidth={0}
            borderRadius={0}
            borderBottomWidth={index < sections.length - 1 ? 1 : 0}
            borderBottomColor={ui.panelBorder}
            overflow="hidden"
            backgroundColor="transparent"
          >
            <AccordionTrigger
              backgroundColor="transparent"
              paddingHorizontal={0}
              paddingVertical="$3.5"
              borderWidth={0}
              width="100%"
              alignItems="center"
              justifyContent="space-between"
              flexDirection="row"
              style={{ textAlign: 'left' }}
              hoverStyle={{ backgroundColor: 'transparent' }}
              pressStyle={{ backgroundColor: 'transparent', opacity: 0.85 }}
            >
              <XStack
                width="100%"
                alignItems="center"
                justifyContent="space-between"
                gap="$3"
                flex={1}
              >
                <Text
                  fontSize={16}
                  fontWeight="700"
                  color={ui.text}
                  flex={1}
                  style={{ textAlign: 'left' }}
                  letterSpacing={-0.2}
                >
                  {section.title}
                </Text>
                {isOpen ? (
                  <Icons.ChevronUp size={18} color={ui.textMuted} />
                ) : (
                  <Icons.ChevronDown size={18} color={ui.textMuted} />
                )}
              </XStack>
            </AccordionTrigger>
            <AccordionContent
              backgroundColor="transparent"
              paddingHorizontal={0}
              paddingTop={0}
              paddingBottom="$4"
              alignItems="stretch"
              width="100%"
              maxWidth="100%"
              style={{ textAlign: 'justify' }}
            >
              <SeeMoreCollapse collapsedHeight={section.collapsedHeight ?? 168}>
                <YStack width="100%" maxWidth="100%" alignSelf="stretch" alignItems="stretch">
                  {section.content}
                </YStack>
              </SeeMoreCollapse>
            </AccordionContent>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
