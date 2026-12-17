-- Disabled legacy seed. It depended on a production-derived user UUID in the
-- former data-copy branch. Never insert that identity into the new staging project.
-- Create synthetic Auth users through the staging Auth admin API/dashboard, then
-- use their generated IDs for explicitly reviewed profile/shop fixtures.
DO $$ BEGIN
  RAISE EXCEPTION 'Legacy data-copy seed is disabled. Use synthetic staging Auth users only.';
END $$;
