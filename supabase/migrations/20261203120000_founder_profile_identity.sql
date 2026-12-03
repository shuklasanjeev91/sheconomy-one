-- Identity model for shop owners:
--   auth.users.raw_user_meta_data.full_name  → person login display name
--   public.profiles.full_name                → person / founder profile name
--   public.shops.shop_name                   → storefront name
-- Profile is never the shop. When a user owns a shop, their profile is the founder.
-- (Legal business name lives on shops.legal_business_name — see 20261203130000.)

COMMENT ON COLUMN public.profiles.full_name IS
  'Person display name. For shop owners this is the founder name — never copy shops.shop_name here.';

COMMENT ON COLUMN public.shops.shop_name IS
  'Storefront name. Distinct from profiles.full_name (founder / person name).';

-- Repair rows where founder profile was overwritten with the shop name while auth still has the person name.
UPDATE public.profiles p
SET
  full_name = trim(u.raw_user_meta_data->>'full_name'),
  updated_at = now()
FROM auth.users u
JOIN public.shops s ON s.user_id = u.id
WHERE p.id = u.id
  AND NULLIF(trim(COALESCE(p.full_name, '')), '') IS NOT NULL
  AND p.full_name IS NOT DISTINCT FROM s.shop_name
  AND NULLIF(trim(COALESCE(u.raw_user_meta_data->>'full_name', '')), '') IS NOT NULL
  AND lower(trim(u.raw_user_meta_data->>'full_name')) IS DISTINCT FROM lower(trim(p.full_name));

-- promote_shop_owner_to_vendor + shop_founder_identity are owned by
-- 20261203130000_shop_legal_business_name.sql (BEFORE INSERT, seeds
-- legal_business_name, never writes profiles.business_name / full_name).
-- Do not redefine them here — re-running this file overwrote production.
