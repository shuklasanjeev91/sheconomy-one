# SHEconomy environments (Git → Vercel → Supabase → EAS)

| Layer | Developer / Preview | Production |
|---|---|---|
| Git | Feature branch / draft PR, QA | Protected main, reviewed release |
| Vercel | Authenticated Preview | www.sheconomy.in |
| Supabase | Independent sheconomy-staging project, Mumbai (`zhzuvcwmwwmrxfgascah`) | sheconomy_db (`zsaqrrzwygzwrlzgymxk`) |
| EAS | Separate development / preview channels and app identities | Production channel and app identities |

The former dev branch contains copied data and is inactive. Do not restore or use it, copy production rows or users, sync production storage, or reuse production service credentials. Never point a Preview deployment at the production database.

## Staging
- Project URL: https://zhzuvcwmwwmrxfgascah.supabase.co
- Credentials: staging-only public anon key in protected Vercel Preview, EAS and local secure settings (never commit secrets).
- Vercel Preview derives its web and server origin from the provider-generated `VERCEL_URL`. Local development and native builds use an independently verified staging origin.
- Staging is synthetic data only. Backend schema metadata and routines are restored in quarantine; no live integrations, cron jobs or payment/webhook credentials are copied.
- Security isolation must be verified before enabling a protected Preview. Production-equivalent functional behavior is a separate QA requirement. Keep all unreviewed functions and sensitive tables inaccessible; use least-privilege policies and test accounts for customer, vendor and admin.
- Only exact approved staging URLs may be configured for Auth redirects; no production URLs or wildcard Vercel domains.
- Payment providers must use their test systems; email/SMS/push/shipping are disabled until independent sandbox credentials and test destinations are verified.

## Release
1. Develop and test on the staging project. Build authenticated Preview for web, and internal Android/iOS binaries using distinct app and push identifiers.
2. Test customer, vendor, admin, auth, checkout, offline and failure recovery. Validate staging permissions with independent test users. Verify integration sandbox behavior and the absence of production requests.
3. Review checks and the exact commit. No merge, live database migration, production deployment, or EAS production OTA without a separate explicit approval. Never promote the staging artifact as-is.
4. Maintain the last-known-good production deployment/runtime for rollback.

See [production isolation](PRODUCTION_ISOLATION.md).
