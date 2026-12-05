-- Seed a developer / test account on the **developer** Supabase only
-- (foujuxgllyciznlenmbw develop branch). Never run against production
-- sheconomy_db (zsaqrrzwygzwrlzgymxk).
--
-- Prerequisites: public schema must already exist on the develop branch.
-- Usage (after schema sync):
--   supabase link --project-ref foujuxgllyciznlenmbw
--   # create auth user via Dashboard Auth → Users → Add user, then run:
--   supabase db query --linked -f scripts/seed-dev-developer-account.sql
--
-- Replace :dev_user_id with the auth.users id created in the Dashboard.

-- Example (uncomment and substitute UUID):
-- update public.profiles
-- set
--   full_name = 'SHEconomy Developer',
--   headline = 'SHEconomy Developer',
--   role = 'A',
--   profile_public = false,
--   privacy_settings = coalesce(privacy_settings, '{}'::jsonb) || '{"is_test_account": true}'::jsonb
-- where id = ':dev_user_id'::uuid;
--
-- update public.shops
-- set
--   shop_name = 'Test Store',
--   tagline = 'Developer test store',
--   shop_metadata = coalesce(shop_metadata, '{}'::jsonb) || '{"is_test_store": true}'::jsonb
-- where owner_id = ':dev_user_id'::uuid;

select 'Edit this script with a real auth user id after schema sync' as next_step;
