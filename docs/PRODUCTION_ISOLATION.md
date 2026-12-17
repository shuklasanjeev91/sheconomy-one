# SHEconomy release isolation

## Release policy

- Development stays on feature branches. Previews and developer devices must use the dedicated isolated staging project, never the live database.
- No production deployment, EAS update, database migration or automatic promotion without a distinct release approval.
- Preview OTA is manual and explicitly targets the preview channel; production OTA is manual, main-only, requires the exact tested commit, and uses only the current runtime. Older runtime overrides are blocked.
- Production React error messages are generic; the shared client logger and diagnostics are local-development-only. Set up protected, redacted telemetry separately before enabling releases; other direct console calls still require audit. Root loading with a slow-load retry, JavaScript-disabled guidance and desktop recovery screens cover common failures, not every possible native/boot crash.
- The build guard checks the selected environment, exact Supabase hostname, anon JWT claims and expiration, origin and known production integration identifiers. It intentionally requires legacy anon JWTs until opaque publishable keys can be validated independently. JWT claims are a consistency check, not a signature or liveness check.

## Required provider-side settings (not changed by this PR)

1. GitHub: require pull requests, review, dismiss stale approval, require **Environment isolation tests**, **Validate before preview or release**, and **Security guards** on main; prohibit bypass, force pushes and deletion. Configure protected production and staging Actions environments. Keep production credentials scoped to production and grant no production Expo access to staging developers. Require production reviewers, prevent self-approval where supported. Do not treat a confirmation input alone as approval.
2. Vercel: disable automatic production-domain assignment / promotion or use deployment checks and a separate protected release pipeline. Production builds only from main, with production-scoped environment variables and an explicit release approval. Preview/development variables must point to verified staging; protect preview deployment access with authentication. Do not supply production approval or credentials in Preview. The staging artifact must never be promoted unchanged; build again with production variables.
3. Supabase: verify the dedicated staging project is healthy, data-free, schema-compatible and restricted before enabling any preview. Inventory secrets, cron, webhooks, edge functions, payment/email/SMS/shipping integrations (some historical migrations embed live callback hosts; audit and correct them in staging before enabling anything); disable all real-world effects and use synthetic test accounts. Do not restore a data-copy branch blindly. Review automatic GitHub integration settings so database production changes cannot happen on code merge.
4. Expo/native: distinct development/preview app IDs, app-group/extension IDs, deep links, notification credentials and test devices are required; checked-in iOS/Android native project configuration must be verified as well as app.config. The native preview gate remains closed until the identifiers and credentials are actually separate. Rebuild internal binaries using the suffixed runtime and verify the server channel mapping. Do not change production runtime or ship older runtime overrides without a separate compatibility-tested release.
5. AWS / provider integrations: use independently configured staging infrastructure/credentials, sandbox payment providers, test email/SMS and shipping, and disabled push until independently verified. No real payments, messages or shipments during testing.

## Configuration

GitHub variables: STAGING_SUPABASE_URL, STAGING_WEB_APP_URL; secret STAGING_SUPABASE_ANON_KEY. STAGING_DATA_VERIFIED=true only after recovery/sanitization/integration verification. Staging environment native release additionally uses NATIVE_ISOLATION_VERIFIED and EXPO_STAGING_TOKEN.

Production GitHub environment: PRODUCTION_SUPABASE_URL, PRODUCTION_SUPABASE_ANON_KEY, PRODUCTION_ONESIGNAL_APP_ID, PRODUCTION_AI_SERVICE_URL, EXPO_PRODUCTION_TOKEN. Reviewer approval mandatory. Keep credentials outside source.

Vercel/EAS: EXPO_PUBLIC_APP_ENV (development/preview/production), EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, EXPO_PUBLIC_WEB_APP_URL, ONE_SERVER_URL. Non-production environments require SHECONOMY_STAGING_DATA_VERIFIED=true only after data and integration review. Non-production persistent domains require SHECONOMY_STAGING_ORIGIN to exactly match the intended, verified staging origin (Vercel Preview derives its origin from the unique, validated VERCEL_URL; keep automatic system environment variables enabled). Production builds require SHECONOMY_PRODUCTION_BUILD_APPROVED=true from controlled release tooling; never set this in development. It is only a build guard, not a substitute for provider approvals. Development may use localhost with the verified staging DB. AI and push defaults do not contact live services from staging.

## Verification and rollback

Run node --test scripts/environment-guard.test.cjs without credentials or network. Quality gates then run unit tests, type checking, native compliance checks and staging web build only after explicit staging configuration and data verification. Before production approval, exercise sign-in, customer/vendor/admin routes, DB outage, offline, slow routes, payment sandbox, native resume/restart and desktop recovery on internal builds. Verify no raw SQL, credentials, stack traces or blank screens for simulated failures. Record evidence, tested commit, installed binary/runtime, Vercel deployment ID and rollback procedure. Preserve last-known-good production web deployment and mobile runtime. Roll back using approved release procedures; do not repair production data as part of a web rollback.

No production schema, data, live deployment, EAS OTA or provider setting is changed by this PR. 

## Dedicated staging recovery (17 December 2026)

The former staging branch is inactive. The approved independent Mumbai project `sheconomy-staging` (`zhzuvcwmwwmrxfgascah`) is now the target for development and Preview. Do not copy production rows, storage objects, user identities, API credentials, webhook destinations, background jobs or unreviewed network-enabled functions. Restore schema metadata, enable RLS before granting access, audit policies/RPCs/triggers and seed only synthetic records. Keep `SHECONOMY_STAGING_DATA_VERIFIED` unset until isolation, data sanitization, endpoint identities and disabled or sandbox-only integrations are independently verified. A protected Preview build is then required to perform functional end-to-end tests; no fallback to the live database is permitted. A healthy Supabase project alone is not proof of functional readiness.

### Staging bootstrap verification

331 application tables, 1,475 table constraints, 1,313 indexes including constraint indexes, 25 quarantined views and 556 quarantined non-network routines restored. Restore is intentionally incomplete: historical network-enabled routines, unsupported views/defaults, storage, Edge Functions, authentication users and cron jobs must not be copied blindly. All application tables have row-level security. Initial reviewed policies: synthetic category read access plus customer owner-scoped profiles, roles, addresses, orders, notifications, carts and vendor-owner shops/membership. No customer rows or production storage objects were copied. No API client can execute the restored routines until individually reviewed. Full production-equivalent staging remains pending route, auth, ownership, integration and device tests.
