-- Hide shops flagged as test stores (shop_metadata.is_test_store = true) from
-- public storefront surfaces. Owners/admins keep full access via existing
-- owner/admin policies. Also tighten marketplace RPCs that are SECURITY DEFINER
-- (they bypass RLS).

CREATE OR REPLACE FUNCTION public.shop_is_test_store(p_metadata jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce((p_metadata ->> 'is_test_store')::boolean, false);
$$;

REVOKE ALL ON FUNCTION public.shop_is_test_store(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.shop_is_test_store(jsonb) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Listings: public read must exclude test stores
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS public_read_active_listings ON public.listings;
CREATE POLICY public_read_active_listings
  ON public.listings
  FOR SELECT
  USING (
    is_active = true
    AND listing_status = 'active'::listing_status_enum
    AND EXISTS (
      SELECT 1
      FROM public.shops s
      WHERE s.id = listings.shop_id
        AND s.is_active = true
        AND s.verified = true
        AND NOT public.shop_is_test_store(s.shop_metadata)
    )
  );

-- ---------------------------------------------------------------------------
-- Shops: public / authenticated catalog reads exclude test stores
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can view public shops" ON public.shops;
CREATE POLICY "Authenticated users can view public shops"
  ON public.shops
  FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND verified = true
    AND is_active = true
    AND NOT public.shop_is_test_store(shop_metadata)
  );

DROP POLICY IF EXISTS "Public can view verified active shops" ON public.shops;
CREATE POLICY "Public can view verified active shops"
  ON public.shops
  FOR SELECT
  USING (
    auth.role() = 'anon'
    AND verified = true
    AND is_active = true
    AND NOT public.shop_is_test_store(shop_metadata)
  );

DROP POLICY IF EXISTS public_read_verified_active_shops ON public.shops;
CREATE POLICY public_read_verified_active_shops
  ON public.shops
  FOR SELECT
  USING (
    is_active = true
    AND verified = true
    AND NOT public.shop_is_test_store(shop_metadata)
  );

-- ---------------------------------------------------------------------------
-- SECURITY DEFINER search / ranking RPCs
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_listings(
  p_search_term text DEFAULT NULL::text,
  p_listing_type listing_type_enum DEFAULT NULL::listing_type_enum,
  p_shop_id uuid DEFAULT NULL::uuid,
  p_min_price numeric DEFAULT NULL::numeric,
  p_max_price numeric DEFAULT NULL::numeric,
  p_tags text[] DEFAULT NULL::text[],
  p_is_featured boolean DEFAULT NULL::boolean,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  title text,
  description text,
  listing_type listing_type_enum,
  price numeric,
  shop_name character varying,
  shop_verified boolean,
  primary_image_url text,
  is_featured boolean,
  slug text,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  RETURN QUERY
  SELECT
    l.id,
    l.title,
    l.description,
    l.listing_type,
    l.price,
    s.shop_name,
    s.verified,
    (
      SELECT li.image_url
      FROM public.listing_images li
      WHERE li.listing_id = l.id AND li.is_primary = true
      LIMIT 1
    ) AS primary_image_url,
    l.is_featured,
    l.slug,
    l.created_at
  FROM public.listings l
  JOIN public.shops s ON l.shop_id = s.id
  WHERE l.is_active = true
    AND l.listing_status = 'active'
    AND s.is_active = true
    AND s.verified = true
    AND NOT public.shop_is_test_store(s.shop_metadata)
    AND (
      p_search_term IS NULL
      OR (
        l.title ILIKE '%' || p_search_term || '%'
        OR l.description ILIKE '%' || p_search_term || '%'
        OR s.shop_name ILIKE '%' || p_search_term || '%'
        OR EXISTS (
          SELECT 1
          FROM unnest(regexp_split_to_array(btrim(p_search_term), '\s+')) AS token
          WHERE length(token) >= 3
            AND (
              s.shop_name ILIKE '%' || token || '%'
              OR l.title ILIKE '%' || token || '%'
              OR l.description ILIKE '%' || token || '%'
            )
        )
      )
    )
    AND (p_listing_type IS NULL OR l.listing_type = p_listing_type)
    AND (p_shop_id IS NULL OR l.shop_id = p_shop_id)
    AND (p_min_price IS NULL OR l.price >= p_min_price)
    AND (p_max_price IS NULL OR l.price <= p_max_price)
    AND (p_tags IS NULL OR l.tags && p_tags)
    AND (p_is_featured IS NULL OR l.is_featured = p_is_featured)
  ORDER BY
    CASE WHEN p_search_term IS NOT NULL THEN
      ts_rank(
        to_tsvector(
          'english',
          coalesce(l.title, '') || ' ' || coalesce(l.description, '') || ' ' || coalesce(s.shop_name, '')
        ),
        plainto_tsquery('english', p_search_term)
      )
    ELSE 0
    END DESC,
    CASE
      WHEN p_search_term IS NOT NULL AND s.shop_name ILIKE '%' || split_part(btrim(p_search_term), ' ', 1) || '%'
        THEN 1
      ELSE 0
    END DESC,
    l.created_at DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_marketplace_trending_listings(
  days_back integer DEFAULT 30,
  max_results integer DEFAULT 40
)
RETURNS TABLE(id uuid, order_count bigint, trending_score numeric)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT
    l.id,
    COALESCE(oi.order_count, 0) AS order_count,
    (
      COALESCE(oi.order_count, 0) * 10
      + COALESCE(l.total_reviews, 0) * 2
      + CASE WHEN l.is_featured THEN 5 ELSE 0 END
    )::numeric AS trending_score
  FROM public.listings l
  INNER JOIN public.shops s ON l.shop_id = s.id
  LEFT JOIN (
    SELECT
      oi.listing_id,
      COUNT(*)::bigint AS order_count
    FROM public.order_items oi
    INNER JOIN public.orders o ON oi.order_id = o.id
    WHERE
      o.created_at >= NOW() - make_interval(days => days_back)
      AND o.status IN ('completed', 'delivered', 'paid', 'processing', 'shipped')
    GROUP BY oi.listing_id
  ) oi ON l.id = oi.listing_id
  WHERE
    l.is_active = true
    AND l.listing_status = 'active'
    AND l.quantity > 0
    AND s.is_active = true
    AND NOT public.shop_is_test_store(s.shop_metadata)
    AND l.created_at < NOW() - INTERVAL '14 days'
    AND (
      COALESCE(oi.order_count, 0) >= 1
      OR COALESCE(l.total_reviews, 0) >= 2
      OR l.is_featured = true
    )
  ORDER BY trending_score DESC, l.created_at DESC
  LIMIT max_results;
$$;

CREATE OR REPLACE FUNCTION public.get_marketplace_bestseller_listings(
  days_back integer DEFAULT 90,
  min_orders integer DEFAULT 1,
  max_results integer DEFAULT 40
)
RETURNS TABLE(id uuid, order_count bigint)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT
    l.id,
    oi.order_count
  FROM public.listings l
  INNER JOIN public.shops s ON l.shop_id = s.id
  INNER JOIN (
    SELECT
      oi.listing_id,
      COUNT(*)::bigint AS order_count
    FROM public.order_items oi
    INNER JOIN public.orders o ON oi.order_id = o.id
    WHERE
      o.created_at >= NOW() - make_interval(days => days_back)
      AND o.status IN ('completed', 'delivered', 'paid', 'processing', 'shipped')
    GROUP BY oi.listing_id
    HAVING COUNT(*) >= min_orders
  ) oi ON l.id = oi.listing_id
  WHERE
    l.is_active = true
    AND l.listing_status = 'active'
    AND l.quantity > 0
    AND s.is_active = true
    AND NOT public.shop_is_test_store(s.shop_metadata)
  ORDER BY oi.order_count DESC, l.average_rating DESC NULLS LAST
  LIMIT max_results;
$$;
