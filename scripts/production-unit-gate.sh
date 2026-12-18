#!/usr/bin/env bash
# Critical unit tests that must pass before staging → main.
# Expand this list as the full suite is brought back to green.
set -euo pipefail

yarn vitest run \
  tests/unit/commerce/listing-image-url.test.ts \
  tests/unit/errors/user-facing.test.ts \
  tests/unit/supabase/function-error.test.ts \
  tests/unit/calendar/connections-oauth-error.test.ts
