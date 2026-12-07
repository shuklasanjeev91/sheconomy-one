# Environments (Git → Vercel → Supabase → EAS)

SHEconomy One uses one GitHub repo and two Supabase backends so developers never
mutate live customer data while testing.

| Layer | Developer / Preview | Production |
|---|---|---|
| **Git** | Feature branch / PR | `main` |
| **Vercel** | Preview + Development targets | Production (`www.sheconomy.in`) |
| **Supabase** | `sheconomy_db` persistent **`dev`** branch with data (`gltdpaejvweihkpvfozd`) | `sheconomy_db` (`zsaqrrzwygzwrlzgymxk`) |
| **EAS Update** | `preview` / `development` channels | `production` channel |
| **`EXPO_PUBLIC_APP_ENV`** | `preview` or `development` | `production` |

## Why a `dev` branch (not a second project yet)

Creating a brand-new Supabase project (`sheconomy_db_dev`) was blocked by
**overdue invoices** on the SHEconomy org. Until those are settled, the
developer database is the persistent **`dev`** preview branch under
`sheconomy_db`, created with `--with-data` so tables, rows, auth users, and
storage metadata match production:

- API URL: `https://gltdpaejvweihkpvfozd.supabase.co`
- Dashboard: Supabase → sheconomy_db → Branches → `dev`
- Physical storage **files** are synced from production separately (branch
  clones DB metadata only)
- The empty non-data `develop` branch was removed; use only `dev`

After invoices are paid, prefer promoting that branch to a standalone project
named `sheconomy_db_dev` (or create a new project and re-point Preview/EAS).

### Auth URLs on `dev`

Site URL: `http://localhost:8081`

Allow list includes localhost (`8081` / `3000`), `https://*.vercel.app/**`,
`https://sheconomy-one-eight.vercel.app/**`, and `sheconomy://**` deep links.

### Edge function secrets on `dev`

Copied from local `.env` (Twilio, Resend, Gemini/Google AI, OneSignal, EasyShip,
OpenAI, notification cron, exchange rates, web/app URLs). PayU mode flags on
`dev` are set to **test** (`PAYU_ENV`, `PLATFORM_PAYU_ENV`,
`PAYU_BASE_URL=https://test.payu.in`).

Production-only credential secrets that are **not** available locally remain
unset on `dev` until pasted once:

`PAYMENT_ENCRYPTION_KEY`, `PAYU_*` merchant keys/salts/MID, `LIVEKIT_*`,
`FACEPP_*`, `MEDIASOUP_*`, `S3_*`, `WHATSAPP_CLOUD_*`, `EASYSHIP_WEBHOOK_SECRET`

```bash
# Example after you have values in a local env file (do not commit it)
npx supabase secrets set --env-file ./dev-missing-secrets.env \
  --project-ref gltdpaejvweihkpvfozd
```

`PAYMENT_ENCRYPTION_KEY` must match production if you need to decrypt vendor
credentials that were cloned with `--with-data`.

### Refreshing data from production

```bash
# Recreate branch (new ref — update Vercel/EAS/config afterwards)
npx supabase branches create dev --remote=zsaqrrzwygzwrlzgymxk \
  --persistent --with-data --yes
```

Then re-run the storage file sync (prod → branch) if media is missing, re-copy
edge secrets, and re-apply Auth URLs above.

## Promote workflow (always `dev` → production)

**Rule:** every change goes to the developer profile first, then production.
Never hot-fix production and backfill `dev` later (except an explicit
emergency production-only fix — then sync `dev` immediately after).

1. **Develop on `dev`.** Local `.env` points at the `dev` Supabase URL (see
   [`.env.example`](../.env.example)). Apply migrations, edge functions,
   secrets, Auth config, and Preview/Development envs here first.
2. **Verify on `dev`.** Auth, shops, cart, and the changed flow against
   developer data only (Vercel Preview / EAS `preview`·`development`).
3. **Promote to production.** After `dev` is green, apply the same change to
   production Supabase (`zsaqrrzwygzwrlzgymxk`), Production Vercel, and
   production EAS / OTA as needed.
4. **Merge to `main`** when the JS/app change is ready. Production stays on
   `sheconomy_db`; Preview stays on `dev`.
5. **Never** run destructive SQL, `reset`, or seed wipes against production.

## Local config cheat sheet

```bash
# Developer (default)
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_SUPABASE_URL=https://gltdpaejvweihkpvfozd.supabase.co

# Production-shaped local smoke (rare)
EXPO_PUBLIC_APP_ENV=production
EXPO_PUBLIC_SUPABASE_URL=https://zsaqrrzwygzwrlzgymxk.supabase.co
```

`config/supabase-public.ts` falls back by `EXPO_PUBLIC_APP_ENV`: production →
prod constants; anything else → developer constants.

## Safety rules

- Preview must never share production Supabase credentials.
- Production Vercel envs are target=`production` only for Supabase URL/anon key
  and canonical `www.sheconomy.in` origins.
- Store admins and test accounts on **production** still hide public discovery;
  they do not unlock raw error dumps (that stays `__DEV__`-only).
