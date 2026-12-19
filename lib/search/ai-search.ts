import { searchWithAi, type AiSearchResult } from '~/lib/ai/client'
import type { ListingBrowseFilters } from '~/commerce/lib/filters'
import { answerForWeekendPlan } from '~/lib/search/weekend-plan'
import { classRoutes } from '~/lib/routes'
import { suggestFocusTokens, suggestIntent } from '~/lib/search/suggest-intent'

export type AiSearchModeResult = AiSearchResult & {
  filters: ListingBrowseFilters
}

/**
 * Prefer the shopper's typed brand/shop name when AI padded it with category fluff.
 * Keeps ranking and ILIKE matching aligned with what they typed.
 */
export function resolveAiListingSearchTerm(original: string, aiTerm: string): string {
  const typed = original.trim()
  const generated = aiTerm.trim()
  if (!typed) return generated
  if (!generated) return typed

  const typedTokens = typed.split(/\s+/).filter(Boolean)
  if (typedTokens.length > 2) return generated

  const typedLower = typed.toLowerCase()
  const generatedLower = generated.toLowerCase()
  if (
    generatedLower !== typedLower &&
    generatedLower.includes(typedLower) &&
    generated.length > typed.length + 2
  ) {
    return typed
  }

  return generated
}

/**
 * Natural-language marketplace search via the ai-assist edge function.
 */
export async function runAiSearch(message: string, location?: string | null): Promise<AiSearchModeResult> {
  const trimmed = message.trim()
  if (!trimmed) {
    throw new Error('Enter what you are looking for.')
  }

  const intent = suggestIntent(trimmed)
  const result = await searchWithAi({
    message: trimmed,
    location,
    product: intent === 'program' ? 'class' : intent === 'listing' || intent === 'shop' ? 'commerce' : 'community',
  })

  if (intent === 'program' && result.hits.length === 0) {
    const focus = suggestFocusTokens(trimmed)
      .filter((token) => !['class', 'classes', 'course', 'courses', 'program', 'programs', 'lesson', 'lessons'].includes(token))
      .join(' ')
    const { programToSearchFields, searchPrograms } = await import('~/class/lib/program-search')
    const { programs } = await searchPrograms(focus || trimmed, 12)
    if (programs.length) {
      result.resultKind = 'program'
      result.hits = programs.map((program) => {
        const fields = programToSearchFields(program)
        return {
          id: fields.id,
          kind: 'program',
          title: fields.title,
          subtitle: fields.subtitle ?? '',
          href: String(classRoutes.program(fields.slug)),
        }
      })
      result.entityIds = result.hits.map((hit) => hit.id)
      result.answer = `Here are classes matching “${focus || trimmed}”.`
      result.usedFallback = true
    }
  }
  const filters: ListingBrowseFilters = {}
  if (result.filters?.minPrice != null && Number.isFinite(result.filters.minPrice)) {
    filters.minPrice = result.filters.minPrice
  }
  if (result.filters?.maxPrice != null && Number.isFinite(result.filters.maxPrice)) {
    filters.maxPrice = result.filters.maxPrice
  }
  if (result.filters?.listingType === 'physical' || result.filters?.listingType === 'digital') {
    filters.listingType = result.filters.listingType
  }

  return {
    ...result,
    answer: answerForWeekendPlan(trimmed, result.answer),
    searchTerm: resolveAiListingSearchTerm(trimmed, result.searchTerm.trim() || trimmed),
    filters,
  }
}

export function buildAiSearchHref(query: string): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('q', q)
  params.set('mode', 'ai')
  params.set('scope', 'all')
  return `/search?${params.toString()}`
}
