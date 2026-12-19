import { useEffect, useState } from 'react'

import type { CommunityPost } from '~/community/lib/community'
import { hydrateCommunityPostMedia, restrictPostsByAudience } from '~/community/lib/community'
import { normalizePostVisibility } from '~/community/lib/post-visibility'
import { toUserFacingError } from '~/lib/errors/user-facing'
import { supabase } from '~/lib/supabase/client'

type PostRow = {
  id: string
  content: string | null
  image_url: string | null
  image_urls?: string[] | null
  media_urls: string[] | null
  video_url?: string | null
  video_urls?: string[] | null
  created_at: string | null
  post_type: string | null
  user_id: string | null
  like_count: number | null
  total_comments: number | null
  author_name: string | null
  author_headline: string | null
  author_avatar: string | null
  is_pinned?: boolean | null
  visibility?: string | null
}

function mapPost(row: PostRow): CommunityPost {
  return {
    id: row.id,
    content: row.content ?? '',
    image_url: row.image_url,
    image_urls: row.image_urls?.length ? row.image_urls : null,
    media_url: null,
    media_urls: row.media_urls,
    video_url: row.video_url ?? null,
    video_urls: row.video_urls?.length ? row.video_urls : null,
    created_at: row.created_at,
    post_type: row.post_type,
    user_id: row.user_id,
    company_id: null,
    group_id: null,
    like_count: row.like_count,
    comment_count: row.total_comments,
    engagement_score: null,
    total_reactions: row.like_count,
    reaction_counts: null,
    author_verified: null,
    author_blue_verified: null,
    author: {
      full_name: row.author_name?.trim() || null,
      username: null,
      avatar_url: row.author_avatar?.trim() || null,
      headline: row.author_headline?.trim() || null,
    },
    company: null,
    group: null,
    event_title: null,
    event_description: null,
    event_start_time: null,
    event_end_time: null,
    event_location: null,
    event_rsvp_enabled: null,
    community_event_id: null,
    poll: null,
    listing_id: null,
    celebration: null,
    product: null,
    products: null,
    shop: null,
    link: null,
    article_title: null,
    article_tags: null,
    original_post_id: null,
    repost_comment: null,
    originalPost: null,
    is_pinned: !!row.is_pinned,
    visibility: normalizePostVisibility(row.visibility),
  }
}

export function useUserPosts(userId?: string, limit = 5) {
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) {
      setPosts([])
      return
    }

    let cancelled = false
    setIsLoading(true)
    setError(null)

    void (async () => {
      try {
        const { data, error: postsError } = await supabase
          .from('posts_with_stats')
          .select(
            'id, content, image_url, image_urls, media_urls, video_url, video_urls, created_at, post_type, user_id, like_count, total_comments, author_name, author_headline, author_avatar, is_pinned, visibility',
          )
          .eq('user_id', userId)
          .eq('is_deleted', false)
          .order('created_at', { ascending: false })
          .limit(limit)

        if (cancelled) return

        if (postsError) {
          setError(toUserFacingError(postsError, 'Could not load posts'))
          setPosts([])
          return
        }

        const { data: profile } = await supabase
          .from('profiles')
          .select('username, full_name, avatar_url')
          .eq('id', userId)
          .maybeSingle()

        if (cancelled) return

        const mapped = (data ?? []).map((row) => {
          const post = mapPost(row)
          if (!post.author) return post
          return {
            ...post,
            author: {
              ...post.author,
              username: profile?.username?.trim() || null,
              full_name: post.author.full_name || profile?.full_name?.trim() || null,
              avatar_url: post.author.avatar_url || profile?.avatar_url?.trim() || null,
            },
          }
        })
        const hydrated = await restrictPostsByAudience(await hydrateCommunityPostMedia(mapped))
        if (cancelled) return
        setPosts(hydrated)
      } catch (err) {
        if (cancelled) return
        setError(toUserFacingError(err, 'Could not load posts'))
        setPosts([])
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [userId, limit])

  return { posts, isLoading, error }
}
