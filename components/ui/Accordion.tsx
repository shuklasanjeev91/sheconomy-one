import { Accordion as TAccordion, styled } from 'tamagui'

export const Accordion = TAccordion

export const AccordionItem = styled(TAccordion.Item, {
  name: 'AccordionItem',
  borderRadius: '$5',
  overflow: 'hidden',
  borderWidth: 1,
  borderColor: '$borderColor',
})

export const AccordionTrigger = styled(
  TAccordion.Trigger,
  {
    name: 'AccordionTrigger',
    backgroundColor: '$color2',
    paddingHorizontal: '$4',
    paddingVertical: '$3.5',
    fontWeight: '600',
    // Marketplace pattern: title left, chevron right — never centered.
    justifyContent: 'space-between',
    alignItems: 'center',
    flexDirection: 'row',
    width: '100%',
    textAlign: 'left',
    hoverStyle: { backgroundColor: '$color3' },
  } as any
)

export const AccordionContent = styled(TAccordion.Content, {
  name: 'AccordionContent',
  backgroundColor: '$background',
  paddingHorizontal: '$4',
  paddingVertical: '$3.5',
  alignItems: 'stretch',
  width: '100%',
  maxWidth: '100%',
  // Body copy fills the card and justifies; titles stay left on the trigger.
  textAlign: 'justify',
})