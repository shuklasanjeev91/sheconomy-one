import { supabase } from '~/lib/supabase/client'

import {
  getProgramSlug,
  getProgramThumbnailUrl,
  type Program,
  type ProgramAuthor,
} from '~/class/lib/programs'

import { programSearchNeedles } from '~/class/lib/program-search-needles'

export { programSearchNeedles }

type ProgramSearchRow = {
  id: string
  title: string
  description: string | null
  category: string | null
  image_url: string | null
  video_url: string | null
  audio_url: string | null
  media_type: string | null
  seo_slug: string | null
  author_id: string | null
  profiles: ProgramAuthor | ProgramAuthor[] | null
}

function mapAuthor(profiles: ProgramAuthor | ProgramAuthor[] | null): ProgramAuthor | null {
  if (!profiles) return null
  return Array.isArray(profiles) ? profiles[0] ?? null : profiles
}

function mapProgram(row: ProgramSearchRow): Program {
  const author = mapAuthor(row.profiles)
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    category: row.category ?? '',
    duration: '',
    image_url: row.image_url,
    video_url: row.video_url,
    audio_url: row.audio_url,
    media_type: row.media_type ?? 'video',
    language: '',
    view_count: 0,
    like_count: 0,
    listen_count: 0,
    featured: false,
    published_at: null,
    seo_slug: row.seo_slug,
    author_id: row.author_id,
    external_author_id: null,
    author,
  }
}

/**
 * Search published class programs by title, description, or category.
 * Cross-platform (web / iOS / Android) via Supabase.
 */
export async function searchPrograms(
  query: string,
  limit = 12,
): Promise<{ programs: Program[]; error: string | null }> {
  const trimmed = query.trim()
  if (!trimmed) {
    return { programs: [], error: null }
  }

  const needles = programSearchNeedles(trimmed)
  if (!needles.length) return { programs: [], error: null }

  const orFilter = needles
    .flatMap((needle) => [
      `title.ilike.%${needle}%`,
      `description.ilike.%${needle}%`,
      `category.ilike.%${needle}%`,
    ])
    .join(',')

  const { data, error } = await supabase
    .from('programs')
    .select(
      `
      id,
      title,
      description,
      category,
      image_url,
      video_url,
      audio_url,
      media_type,
      seo_slug,
      author_id,
      profiles:author_id ( full_name, username, avatar_url )
    `,
    )
    .not('published_at', 'is', null)
    .or(orFilter)
    .order('published_at', { ascending: false })
    .limit(Math.max(limit * 3, limit))

  if (error) {
    return { programs: [], error: error.message }
  }

  const programs = ((data ?? []) as ProgramSearchRow[])
    .map(mapProgram)
    .sort((a, b) => programMatchScore(b, needles) - programMatchScore(a, needles))
    .slice(0, limit)
  return { programs, error: null }
}

function programMatchScore(program: Program, needles: string[]): number {
  const hay = `${program.title} ${program.description} ${program.category}`.toLowerCase()
  return needles.reduce((score, needle) => score + (hay.includes(needle) ? 1 : 0), 0)
}

export function programToSearchFields(program: Program) {
  const slug = getProgramSlug(program)
  return {
    id: program.id,
    title: program.title,
    subtitle: program.author?.full_name || program.author?.username || program.category || null,
    imageUrl: getProgramThumbnailUrl(program),
    slug,
  }
}
