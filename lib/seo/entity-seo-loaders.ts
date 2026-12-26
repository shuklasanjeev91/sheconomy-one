import type { LoaderProps } from 'one'

import { safeDecodeURIComponent } from '~/lib/url/safe-decode'

import { fetchCompanyBySlug } from '~/community/lib/companies'
import { collectPostMedia } from '~/community/lib/post-media'
import { fetchEvent } from '~/community/lib/events'
import { fetchGroup } from '~/community/lib/groups'
import { fetchJob } from '~/community/lib/jobs'
import { fetchPublicProfile } from '~/community/lib/network'
import { fetchProgramBySlug } from '~/class/lib/programs'
import { fetchMeetingByCode } from '~/co-work/lib/meetings'
import type { Meeting } from '~/co-work/lib/types'
import { getContentCoverUrl, getContentTeaser } from '~/lib/cms/cms.utils'
import { BRAND_NAME } from '~/config/brand'
import {
  appRoutes,
  blogRoutes,
  classRoutes,
  commerceRoutes,
  communityRoutes,
  coWorkRoutes,
} from '~/lib/routes'
import { pageSeo, plainSnippet, readRouteParam } from '~/lib/seo/seo-helpers'
import { stripSiteNameSuffix, type PageSeo } from '~/lib/seo/seo'
import { publishSsrPageSeo } from '~/lib/seo/ssr-page-seo-slot'
import { readSsrCache, writeSsrMemoryCache } from '~/lib/ssr/ssr-memory-cache'
import { supabase } from '~/lib/supabase'

export type EntitySeoLoaderResult = {
  seo: PageSeo
} | null

function publish(seo: PageSeo | null, path?: string | null): EntitySeoLoaderResult {
  publishSsrPageSeo(seo, path ?? seo?.canonicalPath ?? null)
  return seo ? { seo } : null
}

function resolveFromPath(
  params: Record<string, string | string[] | undefined>,
  key: string,
  path: string | undefined,
  pattern: RegExp,
): string {
  const fromParams = readRouteParam(params[key])
  if (fromParams && !fromParams.startsWith(':')) return fromParams
  const match = (path || '').match(pattern)
  if (!match?.[1] || match[1].startsWith(':')) return ''
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

function formatMeetingSeoTime(meeting: Meeting): string {
  if (meeting.status === 'active' || meeting.status === 'instant') return 'Live now'
  if (!meeting.scheduled_at) return 'Time to be announced'

  try {
    return `Scheduled for ${new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: meeting.time_zone ?? undefined,
      timeZoneName: meeting.time_zone ? 'short' : undefined,
    }).format(new Date(meeting.scheduled_at))}`
  } catch {
    return `Scheduled for ${new Intl.DateTimeFormat('en-US', {
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date(meeting.scheduled_at))}`
  }
}

export function buildMeetingPageSeo(meeting: Meeting): PageSeo {
  const hostName =
    meeting.host?.full_name?.trim() ||
    meeting.host?.username?.trim() ||
    `${BRAND_NAME} member`
  const details = [
    plainSnippet(meeting.description, 150),
    `Hosted by ${hostName}`,
    formatMeetingSeoTime(meeting),
    `Join this Co-work meeting on ${BRAND_NAME}.`,
  ].filter(Boolean)

  return pageSeo({
    title: meeting.title,
    description: details.join(' · '),
    image: meeting.host?.avatar_url || '/app-icon-adaptive.png',
    canonicalPath: String(coWorkRoutes.meeting(meeting.meeting_code)),
    noindex: true,
  })
}

export async function meetingSeoLoader({
  params,
  path,
}: LoaderProps<{ code?: string }>): Promise<EntitySeoLoaderResult> {
  const code = resolveFromPath(
    params ?? {},
    'code',
    path,
    /\/co-work\/meeting\/([^/?#]+)/i,
  )
  if (!code) return publish(null, path)

  try {
    const meeting = await fetchMeetingByCode(code)
    if (!meeting) {
      return publish(
        pageSeo({
          title: 'Join Co-work Meeting',
          description: `Open this meeting invitation on ${BRAND_NAME}.`,
          canonicalPath: String(coWorkRoutes.meeting(code)),
          noindex: true,
        }),
        path,
      )
    }
    return publish(buildMeetingPageSeo(meeting), path)
  } catch {
    return publish(
      pageSeo({
        title: 'Join Co-work Meeting',
        description: `Open this meeting invitation on ${BRAND_NAME}.`,
        canonicalPath: String(coWorkRoutes.meeting(code)),
        noindex: true,
      }),
      path,
    )
  }
}

export async function profileSeoLoader({
  params,
  path,
}: LoaderProps<{ username?: string }>): Promise<EntitySeoLoaderResult> {
  const handle = resolveFromPath(params ?? {}, 'username', path, /\/(?:profile|u)\/([^/?#]+)/i)
  if (!handle) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchPublicProfile>>['data']
  try {
    ;({ data } = await fetchPublicProfile(handle))
  } catch {
    return publish(pageSeo({ title: 'Profile', type: 'profile' }), path)
  }
  if (!data) {
    return publish(pageSeo({ title: 'Profile', type: 'profile' }), path)
  }

  const name = data.full_name || data.username || 'Member'
  return publish(
    pageSeo({
      title: name,
      description:
        data.headline?.trim() ||
        plainSnippet(data.bio) ||
        `See ${name}'s profile on ${BRAND_NAME}.`,
      image: data.avatar_url ?? data.cover_url,
      type: 'profile',
      canonicalPath: String(appRoutes.userProfile(data.username || handle)),
    }),
    path,
  )
}

export async function creatorHubSeoLoader(
  props: LoaderProps<{ username?: string }>,
): Promise<EntitySeoLoaderResult> {
  // Same profile card, different canonical URL (/u/...).
  const result = await profileSeoLoader(props)
  if (!result?.seo) return result
  const handle = resolveFromPath(
    props.params ?? {},
    'username',
    props.path,
    /\/u\/([^/?#]+)/i,
  )
  if (!handle) return result
  const seo = {
    ...result.seo,
    title: result.seo.title,
    description:
      result.seo.description ||
      `Shop and follow ${result.seo.title} on ${BRAND_NAME}.`,
    canonicalPath: String(commerceRoutes.creatorHub(handle)),
  }
  return publish(seo, props.path)
}

export async function profileShopSeoLoader({
  params,
  path,
}: LoaderProps<{ username?: string }>): Promise<EntitySeoLoaderResult> {
  const handle = resolveFromPath(
    params ?? {},
    'username',
    path,
    /\/profile\/([^/?#]+)\/shop/i,
  )
  if (!handle) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchPublicProfile>>['data']
  try {
    ;({ data } = await fetchPublicProfile(handle))
  } catch {
    return publish(pageSeo({ title: 'Shop from posts' }), path)
  }
  if (!data) {
    return publish(pageSeo({ title: 'Shop from posts' }), path)
  }

  const name = data.full_name || data.username || 'Member'
  return publish(
    pageSeo({
      title: `Shop from ${name}'s posts`,
      description: `Products ${name} has shared in community posts on ${BRAND_NAME}.`,
      image: data.avatar_url ?? data.cover_url,
      canonicalPath: String(communityRoutes.profileShop(data.username || handle)),
    }),
    path,
  )
}

export async function companySeoLoader({
  params,
  path,
}: LoaderProps<{ slug?: string }>): Promise<EntitySeoLoaderResult> {
  const slug = resolveFromPath(params ?? {}, 'slug', path, /\/community\/company\/([^/?#]+)/i)
  if (!slug) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchCompanyBySlug>>['data']
  try {
    ;({ data } = await fetchCompanyBySlug(slug))
  } catch {
    return publish(pageSeo({ title: 'Company' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Company' }), path)

  return publish(
    pageSeo({
      title: data.name,
      description:
        data.tagline?.trim() ||
        `${data.name} — ${data.industry || 'company'} on ${BRAND_NAME}.`,
      image: data.logo_url ?? data.cover_url,
      canonicalPath: String(communityRoutes.company(data.id || slug)),
    }),
    path,
  )
}

export async function eventSeoLoader({
  params,
  path,
}: LoaderProps<{ id?: string }>): Promise<EntitySeoLoaderResult> {
  const id = resolveFromPath(params ?? {}, 'id', path, /\/community\/events\/([^/?#]+)/i)
  if (!id) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchEvent>>['data']
  try {
    ;({ data } = await fetchEvent(id))
  } catch {
    return publish(pageSeo({ title: 'Event' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Event' }), path)

  return publish(
    pageSeo({
      title: data.title,
      description:
        plainSnippet(data.description) || `Join this event on ${BRAND_NAME}.`,
      image: data.image_url,
      canonicalPath: String(communityRoutes.event(data.id)),
    }),
    path,
  )
}

export async function groupSeoLoader({
  params,
  path,
}: LoaderProps<{ id?: string }>): Promise<EntitySeoLoaderResult> {
  const id = resolveFromPath(params ?? {}, 'id', path, /\/community\/group\/([^/?#]+)/i)
  if (!id) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchGroup>>['data']
  try {
    ;({ data } = await fetchGroup(id))
  } catch {
    return publish(pageSeo({ title: 'Group' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Group' }), path)

  const name = data.title || data.name || 'Group'
  return publish(
    pageSeo({
      title: name,
      description:
        plainSnippet(data.description) || `Join the ${name} group on ${BRAND_NAME}.`,
      image: data.cover_url ?? data.avatar_url,
      canonicalPath: String(communityRoutes.group(data.id)),
    }),
    path,
  )
}

export async function jobSeoLoader({
  params,
  path,
}: LoaderProps<{ id?: string }>): Promise<EntitySeoLoaderResult> {
  const id = resolveFromPath(params ?? {}, 'id', path, /\/community\/jobs\/([^/?#]+)/i)
  if (!id) return publish(null, path)

  let data = null as Awaited<ReturnType<typeof fetchJob>>['data']
  try {
    ;({ data } = await fetchJob(id))
  } catch {
    return publish(pageSeo({ title: 'Job' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Job' }), path)

  return publish(
    pageSeo({
      title: `${data.title} at ${data.company_name}`,
      description:
        plainSnippet(data.description) ||
        `${data.title} — ${data.location}${data.is_remote ? ' (Remote)' : ''}. Apply on ${BRAND_NAME}.`,
      image: data.company_logo,
      canonicalPath: String(communityRoutes.job(data.id)),
    }),
    path,
  )
}

export async function articleSeoLoader({
  params,
  path,
}: LoaderProps<{ id?: string }>): Promise<EntitySeoLoaderResult> {
  const id = resolveFromPath(params ?? {}, 'id', path, /\/community\/article\/([^/?#]+)/i)
  if (!id) return publish(null, path)

  let data = null as {
    id: string
    content: string | null
    image_url: string | null
    image_urls: unknown
    media_urls: unknown
    video_url: string | null
    video_urls: unknown
    author_name: string | null
    author_avatar: string | null
  } | null
  try {
    const result = await supabase
      .from('posts_with_stats')
      .select(
        'id, content, image_url, image_urls, media_urls, video_url, video_urls, author_name, author_avatar',
      )
      .eq('id', id)
      .eq('is_deleted', false)
      .maybeSingle()
    data = result.data
    if (result.error || !data) return publish(pageSeo({ title: 'Article', type: 'article' }), path)
  } catch {
    return publish(pageSeo({ title: 'Article', type: 'article' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Article', type: 'article' }), path)

  const media = collectPostMedia({
    image_url: data.image_url,
    image_urls: Array.isArray(data.image_urls) ? data.image_urls : [],
    media_urls: Array.isArray(data.media_urls) ? data.media_urls : [],
    video_url: data.video_url,
    video_urls: Array.isArray(data.video_urls) ? data.video_urls : [],
  })
  const image =
    media.find((item) => item.kind === 'image')?.url ??
    media[0]?.url ??
    (typeof data.author_avatar === 'string' ? data.author_avatar : null)

  const author = (data.author_name || 'Community member').trim()
  const snippet = plainSnippet(data.content)

  return publish(
    pageSeo({
      title: snippet ? snippet.slice(0, 80) : `Article by ${author}`,
      description: snippet || undefined,
      image,
      type: 'article',
      canonicalPath: String(communityRoutes.article(data.id)),
    }),
    path,
  )
}

export async function hashtagSeoLoader({
  params,
  path,
}: LoaderProps<{ tag?: string }>): Promise<EntitySeoLoaderResult> {
  const raw = resolveFromPath(params ?? {}, 'tag', path, /\/community\/hashtag\/([^/?#]+)/i)
  const tag = safeDecodeURIComponent(raw, raw).replace(/^#/, '').trim()
  if (!tag) return publish(null, path)

  return publish(
    pageSeo({
      title: `#${tag}`,
      description: `Posts tagged #${tag} from the ${BRAND_NAME} community.`,
      canonicalPath: String(communityRoutes.hashtag(tag)),
    }),
    path,
  )
}

export async function blogPostSeoLoader({
  params,
  path,
}: LoaderProps<{ slug?: string }>): Promise<EntitySeoLoaderResult> {
  const slug = resolveFromPath(params ?? {}, 'slug', path, /\/blogs?\/([^/?#]+)/i)
  if (!slug || slug.toLowerCase() === 'index') return publish(null, path)

  let data: {
    slug: string | null
    title: string | null
    seo_title: string | null
    seo_description: string | null
    excerpt: string | null
    body: string | null
    cover_media: unknown
  } | null = null
  try {
    const result = await supabase
      .from('cms_content')
      .select(
        'slug, title, seo_title, seo_description, excerpt, body, cover_media:cms_media!cover_image_id(public_url)',
      )
      .eq('slug', slug)
      .is('deleted_at', null)
      .maybeSingle()
    data = result.data as typeof data
    if (result.error || !data) return publish(pageSeo({ title: 'Blog', type: 'article' }), path)
  } catch {
    return publish(pageSeo({ title: 'Blog', type: 'article' }), path)
  }
  if (!data) return publish(pageSeo({ title: 'Blog', type: 'article' }), path)

  const cover = getContentCoverUrl(data as Parameters<typeof getContentCoverUrl>[0])
  const teaser = getContentTeaser(data as Parameters<typeof getContentTeaser>[0], 220)

  return publish(
    pageSeo({
      title: stripSiteNameSuffix(data.seo_title || data.title),
      description: data.seo_description || teaser || undefined,
      image: cover || null,
      type: 'article',
      canonicalPath: String(blogRoutes.post(data.slug || slug)),
    }),
    path,
  )
}

export type ProgramSeoLoaderResult = {
  seo: PageSeo
  program: Awaited<ReturnType<typeof fetchProgramBySlug>>['program']
} | null

const PROGRAM_SSR_CACHE_KEY = '__sheconomyProgramSsrCache'
const programSsrRefreshing = new Set<string>()

type ProgramSsrCacheEntry = {
  at: number
  result: NonNullable<ProgramSeoLoaderResult>
}

function programSsrCache(): Map<string, ProgramSsrCacheEntry> {
  const g = globalThis as Record<string, unknown>
  const existing = g[PROGRAM_SSR_CACHE_KEY]
  if (existing instanceof Map) return existing as Map<string, ProgramSsrCacheEntry>
  const created = new Map<string, ProgramSsrCacheEntry>()
  g[PROGRAM_SSR_CACHE_KEY] = created
  return created
}

export async function programSeoLoader({
  params,
  path,
}: LoaderProps<{ slug?: string }>): Promise<ProgramSeoLoaderResult> {
  const slug = resolveFromPath(params ?? {}, 'slug', path, /\/class\/([^/?#]+)/i)
  if (!slug) {
    publish(null, path)
    return null
  }

  if (typeof window === 'undefined') {
    const hit = await readSsrCache(
      programSsrCache().get(slug),
      `program:${slug}`,
      (result) => Boolean(result.program),
      (entry) => programSsrCache().set(slug, entry),
    )
    if (hit) {
      publish(hit.result.seo, path)
      if (hit.stale && !programSsrRefreshing.has(slug)) {
        programSsrRefreshing.add(slug)
        void programSeoLoaderFresh(slug, path).finally(() => programSsrRefreshing.delete(slug))
      }
      return hit.result
    }
  }

  return programSeoLoaderFresh(slug, path)
}

async function programSeoLoaderFresh(
  slug: string,
  path?: string | null,
): Promise<ProgramSeoLoaderResult> {
  let program = null as Awaited<ReturnType<typeof fetchProgramBySlug>>['program']
  try {
    ;({ program } = await fetchProgramBySlug(slug))
  } catch {
    const fallback = publish(
      pageSeo({ title: 'Class', canonicalPath: String(classRoutes.program(slug)) }),
      path,
    )
    return fallback ? { seo: fallback.seo, program: null } : null
  }
  if (!program) {
    const fallback = publish(
      pageSeo({ title: 'Class', canonicalPath: String(classRoutes.program(slug)) }),
      path,
    )
    return fallback ? { seo: fallback.seo, program: null } : null
  }

  const published = publish(
    pageSeo({
      title: program.title,
      description:
        plainSnippet(program.description) ||
        `Watch or listen to ${program.title} on ${BRAND_NAME} Classes.`,
      image: program.image_url,
      canonicalPath: String(classRoutes.program(program.seo_slug || program.id || slug)),
    }),
    path,
  )
  const result = published
    ? { seo: published.seo, program }
    : { seo: pageSeo({ title: program.title }), program }
  if (typeof window === 'undefined' && result.program) {
    programSsrCache().set(slug, writeSsrMemoryCache(result, `program:${slug}`))
  }
  return result
}
