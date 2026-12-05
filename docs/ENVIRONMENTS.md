# Environments (Git → Vercel → Supabase → EAS)

SHEconomy One uses one GitHub repo and two Supabase backends so developers never
mutate live customer data while testing.

| Layer | Developer / Preview | Production |
|---|---|---|
| **Git** | Feature branch / PR | `main` |
| **Vercel** | Preview + Development targets | Production (`www.sheconomy.in`) |
| **Supabase** | `sheconomy_db` **develop** branch (`foujuxgllyciznlenmbw`) | `sheconomy_db` (`zsaqrrzwygzwrlzgymxk`) |
| **EAS Update** | `preview` / `development` channels | `production` channel |
| **`EXPO_PUBLIC_APP_ENV`** | `preview` or `development` | `production` |

## Why a develop branch (not a second project yet)

Creating a brand-new Supabase project (`sheconomy_db_dev`) was blocked by
**overdue invoices** on the SHEconomy org. Until those are settled, the
developer database is the persistent **develop** preview branch under
`sheconomy_db`:

- API URL: `https://foujuxgllyciznlenmbw.supabase.co`
- Dashboard: Supabase → sheconomy_db → Branches → `develop`

After invoices are paid, prefer promoting that branch to a standalone project
named `sheconomy_db_dev` (or create a new project and re-point Preview/EAS).

### Schema sync note

Branch auto-migrations can fail because this repo’s migration history starts
mid-life (no full baseline). If `public` tables are empty on develop:

1. Prefer Dashboard → Branches → `develop` → Reset / Rebase after fixing drift, or
2. Dump schema from production and restore onto the branch (ops only), or
3. Settle invoices and create a fresh `sheconomy_db_dev`, then `supabase db push`.

## Promote workflow

1. **Develop** on a feature branch. Local `.env` should point at the develop
   Supabase URL (see [`.env.example`](../.env.example)).
2. **Open a PR.** Vercel Preview and EAS preview OTAs use the developer
   Supabase project. Verify auth, shops, and cart against **dev** data only.
3. **Merge to `main`.** Production Vercel + production EAS OTAs keep using
   `sheconomy_db` (`zsaqrrzwygzwrlzgymxk`).
4. **Never** run destructive SQL, `reset`, or seed wipes against production.

## Local config cheat sheet

```bash
# Developer (default)
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_SUPABASE_URL=https://foujuxgllyciznlenmbw.supabase.co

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
