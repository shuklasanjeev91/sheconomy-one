import { YStack } from '~/components/ui'
import type { ListingSpecification } from '~/lib/listing-detail'

import { HtmlContent } from '~/commerce/components/HtmlContent'
import { ListingSpecifications } from '~/commerce/components/ListingSpecifications'
import { SeeMoreCollapse } from '~/commerce/components/SeeMoreCollapse'
import { SectionTitle } from '~/commerce/components/SectionTitle'

type ListingDetailsPanelProps = {
  description: string | null | undefined
  specifications?: ListingSpecification[]
  /** When false, skip the section heading (accordion already titles it). */
  showTitle?: boolean
  /** Collapse long descriptions behind See more / See less (default true). */
  collapsible?: boolean
  /** Heading when showTitle is true. */
  title?: string
}

export function ListingDetailsPanel({
  description,
  specifications = [],
  showTitle = true,
  collapsible = true,
  title = 'Description',
}: ListingDetailsPanelProps) {
  const hasDescription = !!description?.trim()
  const hasSpecifications = specifications.length > 0

  if (!hasDescription && !hasSpecifications) return null

  const descriptionBody = hasDescription ? <HtmlContent html={description ?? ''} /> : null

  return (
    <YStack gap="$6" width="100%" paddingTop={showTitle ? '$2' : 0}>
      {hasDescription ? (
        <YStack gap="$2" width="100%">
          {showTitle ? <SectionTitle title={title} /> : null}
          {collapsible && descriptionBody ? (
            <SeeMoreCollapse>{descriptionBody}</SeeMoreCollapse>
          ) : (
            descriptionBody
          )}
        </YStack>
      ) : null}

      {hasSpecifications ? (
        <ListingSpecifications specifications={specifications} showTitle={showTitle} />
      ) : null}
    </YStack>
  )
}
