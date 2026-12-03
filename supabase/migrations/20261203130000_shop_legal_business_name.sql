-- Etsy/Amazon-style shop identity:
--   shops.shop_name            → public storefront name
--   shops.legal_business_name  → legal / registered business name (tax, KYC, invoices)
-- Person/founder name stays on profiles.full_name (+ auth display name).
-- profiles.business_name is deprecated and cleared for shop owners.

ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS legal_business_name text;

COMMENT ON COLUMN public.shops.shop_name IS
  'Public storefront name (customer-facing).';

COMMENT ON COLUMN public.shops.legal_business_name IS
  'Legal / registered business name for tax, KYC, and invoices. Distinct from shop_name.';

COMMENT ON COLUMN public.profiles.business_name IS
  'DEPRECATED — do not use. Shop branding lives on shops.shop_name; legal name on shops.legal_business_name; person/founder on profiles.full_name.';

-- Prefer PayU KYC legal_name, then legacy profiles.business_name, then shop_name.
UPDATE public.shops s
SET legal_business_name = COALESCE(
  NULLIF(trim(s.legal_business_name), ''),
  (
    SELECT NULLIF(trim(k.legal_name), '')
    FROM public.shop_payu_kyc k
    WHERE k.shop_id = s.id
    ORDER BY k.updated_at DESC NULLS LAST
    LIMIT 1
  ),
  (
    SELECT NULLIF(trim(p.business_name), '')
    FROM public.profiles p
    WHERE p.id = s.user_id
  ),
  NULLIF(trim(s.shop_name), '')
)
WHERE NULLIF(trim(COALESCE(s.legal_business_name, '')), '') IS NULL;

-- Clear legacy profile business names for anyone who owns a shop.
UPDATE public.profiles p
SET
  business_name = NULL,
  updated_at = now()
WHERE EXISTS (SELECT 1 FROM public.shops s WHERE s.user_id = p.id)
  AND NULLIF(trim(COALESCE(p.business_name, '')), '') IS NOT NULL;

-- Promote vendor role only — never write shop branding onto the person profile.
CREATE OR REPLACE FUNCTION public.promote_shop_owner_to_vendor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NULLIF(trim(COALESCE(NEW.legal_business_name, '')), '') IS NULL
     AND NULLIF(trim(COALESCE(NEW.shop_name, '')), '') IS NOT NULL THEN
    NEW.legal_business_name := trim(NEW.shop_name);
  END IF;

  UPDATE public.profiles
  SET
    role = CASE
      WHEN COALESCE(role, 'U') IN ('A', 'V') THEN role
      ELSE 'V'
    END,
    updated_at = now()
  WHERE id = NEW.user_id;

  RETURN NEW;
END;
$$;

-- Seed legal_business_name on INSERT before the row is written.
DROP TRIGGER IF EXISTS trg_promote_shop_owner_to_vendor ON public.shops;

CREATE TRIGGER trg_promote_shop_owner_to_vendor
  BEFORE INSERT ON public.shops
  FOR EACH ROW
  EXECUTE FUNCTION public.promote_shop_owner_to_vendor();

COMMENT ON FUNCTION public.promote_shop_owner_to_vendor() IS
  'Before shop insert: seed legal_business_name from shop_name when empty, and promote owner to vendor. Never writes profiles.business_name or profiles.full_name.';

DROP VIEW IF EXISTS public.shop_founder_identity;

CREATE VIEW public.shop_founder_identity AS
SELECT
  s.id AS shop_id,
  s.slug AS shop_slug,
  s.shop_name,
  s.legal_business_name,
  s.user_id AS founder_user_id,
  p.full_name AS founder_full_name,
  p.username AS founder_username,
  NULLIF(trim(COALESCE(u.raw_user_meta_data->>'full_name', '')), '') AS auth_display_name
FROM public.shops s
JOIN public.profiles p ON p.id = s.user_id
JOIN auth.users u ON u.id = s.user_id;

COMMENT ON VIEW public.shop_founder_identity IS
  'Shop storefront + legal business name joined to founder profile and auth display name.';

GRANT SELECT ON public.shop_founder_identity TO authenticated;
