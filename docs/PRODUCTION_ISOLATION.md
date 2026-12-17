# SHEconomy production isolation

## Release policy

- Feature work stays on feature branches.
- Pull requests to `main` run quality gates and receive Vercel Preview deployments.
- Production web deployments are allowed only after the PR checks pass and the protected-branch review/merge policy is satisfied.
- EAS production OTA is manual only. The workflow requires a deliberate boolean confirmation, runs only from `main`, and targets the GitHub `production` environment.
- Never publish development or preview OTA updates to the production channel.
- Never run database migrations or merge a Supabase branch into production as part of routine application deployment.

## GitHub configuration required

Create these repository/environment settings before preview builds can run:

| Setting | Type | Purpose |
| --- | --- | --- |
| `STAGING_SUPABASE_URL` | Repository variable | URL of the existing isolated Supabase dev branch |
| `STAGING_SUPABASE_ANON_KEY` | Repository secret | Public anon/publishable key for that dev branch |
| `STAGING_WEB_APP_URL` | Repository variable | Non-production web URL for preview builds |
| `STAGING_ONE_SERVER_URL` | Repository variable | Non-production One server URL |
| `EXPO_TOKEN` | Repository secret | EAS access token |

Audit finding: GitHub currently reports `main` as unprotected (branch protection disabled). The repository API metadata also reports the repository visibility as `public`; confirm that this is intentional because it differs from the earlier private-repository expectation. Do not assume strict release policy is enforced until these settings are corrected.

Configure a GitHub environment named `production` with required reviewers and prevent self-approval where available. Configure a branch ruleset for `main`: require pull requests, at least one approval, dismiss stale approvals, require the Quality gates and Security guards checks, and block force pushes/deletion.

Configure Vercel so pull requests create Preview deployments and only the protected `main` branch is the Production Branch. Keep production environment variables scoped to Production; do not copy them into Preview or Development.

## Supabase dev branch audit status

The Supabase branch listing showed an existing branch named `dev` with project ref `gltdpaejvweihkpvfozd`, `with_data=true`, and preview project status `INACTIVE`. A direct project lookup for that ref returned `Project not found`. Therefore the existing dev branch is not currently verified as a usable staging database.

The preview workflow intentionally no longer embeds that URL/key or points preview clients at `sheconomy.in`. It fails closed until the four staging settings above are populated with a reachable, non-production environment. Do not point these settings at production. Because the branch metadata says it has data, inspect and sanitize its data before granting wider developer access.

No Supabase project, database, migration, branch, production environment variable, Vercel project setting, production deployment, or EAS production update was changed by this branch.

## Mobile OTA channel selection

`app.config.cjs` derives `expo-channel-name` from `EAS_BUILD_PROFILE`:
- `development` profile -> development
- `preview` profile -> preview
- `production` profile -> production
- Local non-EAS builds disable expo-updates.
- The root React error boundary always renders customer-safe recovery copy; developer details remain development-only.
- Root/provider and app-shell Suspense boundaries use a visible loading fallback instead of rendering `null` while lazy chunks load.
- The local `deploy:vercel` script now creates a Preview deployment (no `--prod` flag).

The CI workflows must set `EAS_BUILD_PROFILE` explicitly for OTA commands. Store binaries still need matching EAS build profiles and runtime versions; do not publish OTA updates to a runtime that has not been tested.

## Operational limitations

A friendly error screen and retry behavior reduce user impact, but no system can guarantee zero errors or zero blank screens under every browser, device, network, or backend failure. Add/verify app-wide error boundaries, startup fallback UI, API timeout handling, telemetry, and rollback procedures in a separate source-level audit before claiming that objective is met.
