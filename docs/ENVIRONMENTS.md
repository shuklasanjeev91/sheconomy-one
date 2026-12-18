# Environments (Git → Vercel → Supabase → EAS)

SHEconomy One uses a **three-stage release gate**. Nobody deploys straight to
production: changes move **develop → staging → main**.

| Stage | Git | Vercel | Supabase | EAS |
|---|---|---|---|---|
| **Development** | `develop` + feature PRs into it | Preview (default + `develop`) | `dev` branch `gltdpaejvweihkpvfozd` | `development` / PR preview |
| **Staging** | `staging` | Preview scoped to `staging` | `sheconomy-staging` `zhzuvcwmwwmrxfgascah` | `preview` channel |
| **Production** | `main` only | Production (`www.sheconomy.in`) — **manual promote** after green checks | `sheconomy_db` `zsaqrrzwygzwrlzgymxk` | `production` channel — **manual OTA** |

```mermaid
flowchart LR
  feature[feature_branch] -->|PR| develop[develop]
  develop -->|PR_after_dev_QA| staging[staging]
  staging -->|PR_only_Sanjeev_merge| main[main]
```

## Git rules

- Day-to-day work: branch from **`develop`**, open PRs into **`develop`**.
- After develop QA: PR **`develop` → `staging`** (release-gate workflow enforces head=`develop`).
- After staging QA: PR **`staging` → `main`** (release-gate enforces head=`staging`; CODEOWNERS + ruleset require Sanjeev).
- Merging to `main` does **not** go live by itself. Promote web + OTA manually (below).
- Direct pushes to `main` / `staging` are blocked (GitHub rulesets). Do **not** run `vercel --prod` from a laptop.

Remotes: `origin` (`shuklasanjeev91/sheconomy-one`, Vercel Git source) and
`sheconomy-one` (`sheconomy-one/sheconomy-one`). Push release branches to both.

## Vercel

Project: `sheconomy-one`.

| Target | Supabase | Notes |
|---|---|---|
| **Production** | `zsaqrrzwygzwrlzgymxk` | Builds from `main` stay **Staged** until you Promote |
| **Preview** (feature / `develop`) | `gltdpaejvweihkpvfozd` (dev) | Default Preview + Development |
| **Preview** (`staging` branch) | `zhzuvcwmwwmrxfgascah` | Branch-scoped env overrides |

### Vercel targets (important)

| Git branch | Vercel target | Live `www.sheconomy.in`? |
|---|---|---|
| `develop`, feature branches, PRs | **Preview** only | No |
| `staging` | **Preview** only | No |
| `main` | **Production** build (staged) | Only after manual **Promote** |

`develop` / `staging` never create Production deployments. If you merge
`staging` → `main`, the Production row you see is because the commit is now on
`main` — not because staging itself deployed to prod.

**Deployment Protection:** Vercel Authentication (SSO) is **disabled** on this
project so Preview `*.vercel.app` links open the app instead of a blank white
gate / login redirect. Do not re-enable SSO for `all_except_custom_domains`
without an alternate share-link workflow.

### Manual production (web + app)

Merging `staging` → `main` is only allowed when GitHub checks are green
(**Release gate**, **Production checks / unit**, **Production checks / security**).
Even Sanjeev has **no ruleset bypass** — tests must pass every time.

Live traffic stays on the previous deployment until you promote:

1. **Vercel web** — Project → Deployments → open the new `main` production
   build → **⋯ → Promote**. (Auto-assign Custom Production Domains is off.)
2. **EAS OTA** — GitHub Actions → **EAS Update (production)** → **Run workflow**.
   Do not rely on push-to-`main` for store apps.

Vercel **Development** is for local `vercel` CLI / pull — same as developer Supabase.

## Supabase

| Profile | Ref | Role |
|---|---|---|
| Developer | `gltdpaejvweihkpvfozd` (`sheconomy_db` persistent **`dev`** branch) | Local + develop / feature Preview |
| Staging | `zhzuvcwmwwmrxfgascah` (`sheconomy-staging`) | Staging web + EAS preview |
| Production | `zsaqrrzwygzwrlzgymxk` (`sheconomy_db`) | Live customers |

### Why `dev` branch (not a second developer project yet)

Creating a brand-new Supabase project was blocked by **overdue invoices** on the
SHEconomy org historically. Developer DB remains the persistent **`dev`**
preview branch under `sheconomy_db` (`--with-data`):

- API URL: `https://gltdpaejvweihkpvfozd.supabase.co`
- Dashboard: Supabase → sheconomy_db → Branches → `dev`

Staging is a **standalone** project (`sheconomy-staging`) for pre-prod QA.

### Auth URLs on `dev`

Site URL: `http://localhost:8081`

Allow list includes localhost (`8081` / `3000`), `https://*.vercel.app/**`,
`https://sheconomy-one-eight.vercel.app/**`, and `sheconomy://**` deep links.

### Promote order (always)

1. **Develop** — migrations, edge functions, secrets, Auth URLs on `dev` first.
2. **Staging** — same change on `sheconomy-staging`; verify Vercel `staging` Preview + EAS preview.
3. **Production** — only after staging is green: apply to `zsaqrrzwygzwrlzgymxk`,
   merge `staging` → `main`, then **manually** Promote Vercel + run production OTA.
4. **Never** destructive SQL / `reset` / seed wipes on production.
5. **Never** point Preview/Development at production Supabase credentials.
6. Do not “hot-fix” production first and backfill later unless you explicitly
   order an emergency production-only fix — then sync `dev` + staging immediately.

### Edge secrets on `dev`

Copied from local `.env` (Twilio, Resend, Gemini/Google AI, OneSignal, EasyShip,
OpenAI, notification cron, exchange rates, web/app URLs). PayU mode flags on
`dev` are **test** (`PAYU_ENV`, `PLATFORM_PAYU_ENV`,
`PAYU_BASE_URL=https://test.payu.in`).

```bash
npx supabase secrets set --env-file ./dev-missing-secrets.env \
  --project-ref gltdpaejvweihkpvfozd
```

## Local config cheat sheet

```bash
# Developer (default)
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_SUPABASE_URL=https://gltdpaejvweihkpvfozd.supabase.co

# Staging-shaped local smoke
EXPO_PUBLIC_APP_ENV=preview
EXPO_PUBLIC_SUPABASE_URL=https://zhzuvcwmwwmrxfgascah.supabase.co

# Production-shaped local smoke (rare)
EXPO_PUBLIC_APP_ENV=production
EXPO_PUBLIC_SUPABASE_URL=https://zsaqrrzwygzwrlzgymxk.supabase.co
```

`config/supabase-public.ts` falls back by `EXPO_PUBLIC_APP_ENV`: production →
prod constants; anything else → developer constants (override URL/key via env).

## Production UX bar

Before promoting `staging` → `main`, confirm storefront home:

- Paints hero / shell (no empty `#root`, no indefinite full-page spinner)
- No raw / technical error strings for shoppers
- Error boundaries show friendly recovery (Try again / Go home), not a blank screen
- Soft SPA navigation only — no `window.location` hard reloads on in-app links
- Preview `*.vercel.app` URLs must load without Vercel SSO blanking the page
  (project SSO protection is off; custom domains stay public)

## Safety rules

- Preview must never share production Supabase credentials.
- Production Vercel envs are target=`production` only for Supabase URL/anon key
  and canonical `www.sheconomy.in` origins.
- Store admins and test accounts on **production** still hide public discovery;
  they do not unlock raw error dumps (that stays `__DEV__`-only).
