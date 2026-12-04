-- Repair person profiles that ended up with an empty full_name after shop/legal
-- identity was separated. Prefer shops.legal_business_name when it is a person
-- name (distinct from the public shop_name), otherwise fall back to username so
-- feed avatars can show initials instead of "?".

UPDATE public.profiles AS p
SET
  full_name = COALESCE(
    NULLIF(btrim(s.legal_business_name), ''),
    NULLIF(btrim(p.username), ''),
    p.full_name
  ),
  updated_at = now()
FROM public.shops AS s
WHERE s.user_id = p.id
  AND NULLIF(btrim(COALESCE(p.full_name, '')), '') IS NULL
  AND (
    NULLIF(btrim(COALESCE(s.legal_business_name, '')), '') IS NOT NULL
    OR NULLIF(btrim(COALESCE(p.username, '')), '') IS NOT NULL
  )
  AND (
    NULLIF(btrim(COALESCE(s.legal_business_name, '')), '') IS NULL
    OR NULLIF(btrim(s.legal_business_name), '')
      IS DISTINCT FROM NULLIF(btrim(COALESCE(s.shop_name, '')), '')
  );

-- Also clear empty-string avatars so clients treat them as missing.
UPDATE public.profiles
SET avatar_url = NULL, updated_at = now()
WHERE avatar_url IS NOT NULL
  AND btrim(avatar_url) = '';
