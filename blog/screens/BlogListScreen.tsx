import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Platform } from 'react-native'

import { BlogCard } from '~/blog/components/BlogCard'
import { BlogCategoryFilter } from '~/blog/components/BlogCategoryFilter'
import { BlogFeaturedCard } from '~/blog/components/BlogFeaturedCard'
import { BlogPagination } from '~/blog/components/BlogPagination'
import { BlogPostsGrid } from '~/blog/components/BlogPostsGrid'
import { BlogSearch } from '~/blog/components/BlogSearch'
import { BlogFeaturedSkeleton, BlogListSkeleton } from '~/blog/components/BlogSkeletons'
import { BlogSortSelect } from '~/blog/components/BlogSortSelect'
import { BlogTagFilter } from '~/blog/components/BlogTagFilter'
import type { BlogListBootstrap } from '~/blog/lib/blog-list-loader'
import { parseBlogSort } from '~/blog/lib/blog-utils'
import { PageScroll } from '~/components/layout/PageScroll'
import { IdleMount } from '~/components/IdleMount'
import { usePageSeo } from '~/components/seo/RouteSeo'
const AppBottomSheet = lazy(() =>
  import('~/components/ui/BottomSheet').then((module) => ({ default: module.AppBottomSheet })),
)
import {
  Button,
  Icons,
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { radius } from '~/config/tokens'
import { useAppLayout } from '~/hooks/useAppLayout'
import { loadCategories, loadContents, loadTags } from '~/lib/cms'
import { useAppDispatch, useAppSelector } from '~/lib/store/hooks'
import { useAppUi } from '~/lib/theme/useAppUi'
import { developerErrorText } from '~/lib/errors/user-facing'

const POSTS_PER_PAGE = 9

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const ui = useAppUi()
  return (
    <XStack
      alignItems="center"
      gap="$1.5"
      paddingHorizontal="$3"
      paddingVertical="$1.5"
      borderRadius={radius.pill}
      backgroundColor={ui.roseSurface}
    >
      <Text fontSize={12} fontWeight="600" color={ui.brand}>
        {label}
      </Text>
      <XStack cursor="pointer" onPress={onRemove} pressStyle={{ opacity: 0.7 }}>
        <Icons.X size={12} color={ui.brand} />
      </XStack>
    </XStack>
  )
}

export function BlogListScreen({
  bootstrap = null,
}: {
  bootstrap?: BlogListBootstrap | null
}) {
  const dispatch = useAppDispatch()
  const ui = useAppUi()
  const { isDesktop, safeBottom, gutter } = useAppLayout()

  const cms = useAppSelector((s) => s.cms)
  const items = cms.items.length > 0 ? cms.items : (bootstrap?.items ?? [])
  const contentMeta = cms.items.length > 0 ? cms.contentMeta : (bootstrap?.meta ?? cms.contentMeta)
  const isFetching = cms.isFetching
  const categories = cms.categories
  const tags = cms.tags
  const contentError = cms.contentError

  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [activeTags, setActiveTags] = useState<string[]>([])
  const [sort, setSort] = useState('published_at:desc')
  const [page, setPage] = useState(1)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const { order_by, ascending } = useMemo(() => parseBlogSort(sort), [sort])

  usePageSeo(
    useMemo(
      () => ({
        title: 'Blog',
        description: 'Insights, stories, and resources for women building a new economy.',
        type: 'website' as const,
      }),
      [],
    ),
  )

  useEffect(() => {
    void dispatch(loadCategories())
    void dispatch(loadTags())
  }, [dispatch])

  useEffect(() => {
    void dispatch(
      loadContents({
        replaceFilters: true,
        type: 'post',
        status: 'published',
        search: search.trim() || undefined,
        category_id: categoryId || undefined,
        tag_ids: activeTags.length ? activeTags : undefined,
        order_by,
        ascending,
        page,
        limit: POSTS_PER_PAGE,
        author_id: undefined,
        vendor_id: undefined,
        is_featured: undefined,
      }),
    )
  }, [dispatch, search, categoryId, activeTags, order_by, ascending, page])

  const handleSearch = useCallback((val: string) => {
    setSearch(val)
    setPage(1)
  }, [])

  const handleCategorySelect = useCallback((id: string) => {
    setCategoryId(id)
    setPage(1)
  }, [])

  const handleTagToggle = useCallback((tagId: string) => {
    setActiveTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    )
    setPage(1)
  }, [])

  const handleSort = useCallback((val: string) => {
    setSort(val)
    setPage(1)
  }, [])

  const handleClearAll = useCallback(() => {
    setSearch('')
    setCategoryId('')
    setActiveTags([])
    setSort('published_at:desc')
    setPage(1)
  }, [])

  const hasFilters =
    !!search || !!categoryId || activeTags.length > 0 || sort !== 'published_at:desc'

  const featuredPost =
    !hasFilters && page === 1 ? (items.find((p) => p.is_featured) ?? null) : null
  const regularPosts = featuredPost ? items.filter((p) => p.id !== featuredPost.id) : items

  const filterPanel = (
    <YStack gap="$5">
      <BlogCategoryFilter
        categories={categories}
        activeCategory={categoryId}
        onSelect={handleCategorySelect}
      />
      <BlogTagFilter tags={tags} activeTags={activeTags} onToggle={handleTagToggle} />
      {hasFilters ? (
        <Button size="$3" tone="outline" icon={Icons.X} onPress={handleClearAll}>
          Clear all filters
        </Button>
      ) : null}
    </YStack>
  )

  return (
    <PageScroll
      onRefresh={async () => {
        setPage(1)
        void dispatch(
          loadContents({
            replaceFilters: true,
            type: 'post',
            status: 'published',
            search: search.trim() || undefined,
            category_id: categoryId || undefined,
            tag_ids: activeTags.length ? activeTags : undefined,
            order_by,
            ascending,
            page: 1,
            limit: POSTS_PER_PAGE,
          }),
        )
      }}
    >
      <YStack
        width="100%"
        minHeight="100%"
        backgroundColor={ui.background}
        paddingBottom={safeBottom + 48}
      >
        <YStack
          width="100%"
          maxWidth="100%"
          alignSelf="stretch"
          paddingHorizontal={gutter}
          paddingTop={isDesktop ? '$8' : '$5'}
          gap="$5"
        >
          {/* Header — matches sheconomy_web blogs */}
          <YStack alignItems="center" gap="$2" marginBottom="$2">
            <Text
              fontSize={isDesktop ? 42 : 30}
              fontWeight="800"
              color={ui.brand}
              textAlign="center"
              letterSpacing={-0.6}
            >
              SHEconomy Blog
            </Text>
            <Text
              fontSize={isDesktop ? 17 : 15}
              color={ui.textSecondary}
              textAlign="center"
              width="100%"
              lineHeight={24}
            >
              Insights, stories, and resources for women building a new economy
            </Text>
            <YStack
              width={96}
              height={4}
              borderRadius={999}
              backgroundColor={ui.brand}
              marginTop="$2"
            />
          </YStack>

          {/* Search + filters toggle */}
          <XStack gap="$3" flexWrap="wrap" alignItems="center" justifyContent="center">
            <BlogSearch value={search} onSearch={handleSearch} />
            {!isDesktop ? (
              <Button
                size="$3"
                tone="outline"
                icon={Icons.SlidersHorizontal}
                onPress={() => setFiltersOpen(true)}
              >
                Filters
                {categoryId || activeTags.length
                  ? ` (${(categoryId ? 1 : 0) + activeTags.length})`
                  : ''}
              </Button>
            ) : null}
          </XStack>

          <YStack gap="$2" alignItems="center">
            <Text fontSize={12} fontWeight="700" color={ui.textMuted}>
              Sort by
            </Text>
            <BlogSortSelect value={sort} onSort={handleSort} />
          </YStack>

          {/* Desktop filters */}
          {isDesktop ? (
            <YStack gap="$4">
              <BlogCategoryFilter
                categories={categories}
                activeCategory={categoryId}
                onSelect={handleCategorySelect}
              />
              <BlogTagFilter tags={tags} activeTags={activeTags} onToggle={handleTagToggle} />
            </YStack>
          ) : null}

          {/* Active filter chips */}
          {hasFilters ? (
            <XStack gap="$2" flexWrap="wrap" alignItems="center">
              <Text fontSize={13} color={ui.textMuted}>
                Showing:
              </Text>
              {search ? (
                <FilterChip label={`“${search}”`} onRemove={() => handleSearch('')} />
              ) : null}
              {categoryId ? (
                <FilterChip
                  label={categories.find((c) => c.id === categoryId)?.name || 'Category'}
                  onRemove={() => handleCategorySelect('')}
                />
              ) : null}
              {activeTags.map((tid) => {
                const tag = tags.find((t) => t.id === tid)
                return tag ? (
                  <FilterChip
                    key={tid}
                    label={`#${tag.name}`}
                    onRemove={() => handleTagToggle(tid)}
                  />
                ) : null
              })}
              <Button size="$2" tone="ghost" onPress={handleClearAll}>
                Clear all
              </Button>
            </XStack>
          ) : null}

          {contentError ? (
            <YStack gap="$2">
              <Text color={ui.error}>{developerErrorText(contentError)}</Text>
              <Button
                size="$2"
                tone="outline"
                alignSelf="flex-start"
                onPress={() => {
                  void dispatch(
                    loadContents({
                      replaceFilters: true,
                      type: 'post',
                      status: 'published',
                      search: search.trim() || undefined,
                      category_id: categoryId || undefined,
                      tag_ids: activeTags.length ? activeTags : undefined,
                      order_by,
                      ascending,
                      page,
                      limit: POSTS_PER_PAGE,
                    }),
                  )
                }}
              >
                Try again
              </Button>
            </YStack>
          ) : null}

          {/* Featured */}
          {featuredPost ? (
            <YStack marginBottom="$2">
              {isFetching && items.length === 0 ? (
                <BlogFeaturedSkeleton />
              ) : (
                <BlogFeaturedCard post={featuredPost} />
              )}
            </YStack>
          ) : null}

          {/* Grid */}
          {isFetching && items.length === 0 ? (
            <BlogListSkeleton count={POSTS_PER_PAGE} />
          ) : regularPosts.length === 0 ? (
            <YStack
              alignItems="center"
              justifyContent="center"
              gap="$3"
              paddingVertical="$10"
              borderRadius={radius.card}
              borderWidth={1}
              borderColor={ui.borderSubtle}
              backgroundColor={ui.surface}
            >
              <Icons.Search size={40} color={ui.textMuted} />
              <Text fontSize={20} fontWeight="700" color={ui.text}>
                No articles found
              </Text>
              <Text color={ui.textMuted} textAlign="center" maxWidth={360}>
                {hasFilters
                  ? 'Try adjusting your search or filters'
                  : 'Blog posts will appear here once published'}
              </Text>
              {hasFilters ? (
                <Button size="$3" tone="outline" onPress={handleClearAll}>
                  Clear filters
                </Button>
              ) : null}
            </YStack>
          ) : (
            <YStack gap="$6" width="100%">
              {Platform.OS === 'web' ? (
                <>
                  {!featuredPost && regularPosts[0] ? (
                    <BlogPostsGrid>
                      <BlogCard post={regularPosts[0]} priority />
                    </BlogPostsGrid>
                  ) : null}
                  {regularPosts.length > (featuredPost ? 0 : 1) ? (
                    <IdleMount timeoutMs={2200} fallback={<YStack width="100%" minHeight={320} />}>
                      <BlogPostsGrid>
                        {(featuredPost ? regularPosts : regularPosts.slice(1)).map((post) => (
                          <BlogCard key={post.id} post={post} />
                        ))}
                      </BlogPostsGrid>
                    </IdleMount>
                  ) : null}
                </>
              ) : (
                <BlogPostsGrid>
                  {regularPosts.map((post, index) => (
                    <BlogCard key={post.id} post={post} priority={!featuredPost && index === 0} />
                  ))}
                </BlogPostsGrid>
              )}
              <BlogPagination
                meta={contentMeta}
                onPageChange={(p) => {
                  setPage(p)
                }}
              />
            </YStack>
          )}

          {isFetching && items.length > 0 ? (
            <XStack
              alignSelf="center"
              alignItems="center"
              gap="$2"
              paddingHorizontal="$4"
              paddingVertical="$2.5"
              borderRadius={radius.pill}
              backgroundColor={ui.surface}
              borderWidth={1}
              borderColor={ui.borderSubtle}
            >
              <Spinner size="small" />
              <Text fontSize={13} color={ui.textMuted}>
                Loading…
              </Text>
            </XStack>
          ) : null}
        </YStack>
      </YStack>

      {filtersOpen ? (
        <Suspense fallback={null}>
          <AppBottomSheet open={filtersOpen} onOpenChange={setFiltersOpen} title="Filters" scrollable>
            <YStack padding="$4">{filterPanel}</YStack>
          </AppBottomSheet>
        </Suspense>
      ) : null}
    </PageScroll>
  )
}
