-- Seed a developer / test account on the **developer** Supabase only
-- (gltdpaejvweihkpvfozd develop branch). Never run against production
-- sheconomy_db (zsaqrrzwygzwrlzgymxk).
--
-- Applied during env-split setup:
--   email:    developer@sheconomy.dev
--   username: sheconomy_developer
--   shop:     Test Store (is_test_store)
--   user id:  dec07841-96bd-40fb-8c91-7622d3de6407
--
-- Re-run after a develop branch reset (substitute the Auth user id if needed):
--   npx supabase db query --remote=gltdpaejvweihkpvfozd -f scripts/seed-dev-developer-account.sql --yes

INSERT INTO public.profiles (id, username, full_name, headline, privacy_settings, is_active, account_status)
VALUES (
  'dec07841-96bd-40fb-8c91-7622d3de6407',
  'sheconomy_developer',
  'SHEconomy Developer',
  'SHEconomy Developer',
  '{"show_email": false, "show_phone": false, "profile_public": false, "is_test_account": true}'::jsonb,
  true,
  'active'
)
ON CONFLICT (id) DO UPDATE SET
  username = coalesce(public.profiles.username, EXCLUDED.username),
  full_name = EXCLUDED.full_name,
  headline = EXCLUDED.headline,
  privacy_settings = public.profiles.privacy_settings || EXCLUDED.privacy_settings,
  is_active = true,
  account_status = 'active';

INSERT INTO public.shops (user_id, shop_name, shop_description, slug, shop_metadata, is_active, verified)
SELECT
  'dec07841-96bd-40fb-8c91-7622d3de6407',
  'Test Store',
  'Developer test store — hidden from public discovery',
  'test-store-dev',
  '{"is_test_store": true}'::jsonb,
  true,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.shops WHERE user_id = 'dec07841-96bd-40fb-8c91-7622d3de6407'
);

UPDATE public.shops
SET shop_metadata = coalesce(shop_metadata, '{}'::jsonb) || '{"is_test_store": true}'::jsonb
WHERE user_id = 'dec07841-96bd-40fb-8c91-7622d3de6407';

SELECT p.id, p.username, p.privacy_settings->>'is_test_account' AS is_test_account,
       s.id AS shop_id, s.shop_name, s.shop_metadata->>'is_test_store' AS is_test_store
FROM public.profiles p
LEFT JOIN public.shops s ON s.user_id = p.id
WHERE p.id = 'dec07841-96bd-40fb-8c91-7622d3de6407';
