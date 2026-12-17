# Staging storefront recovery
Only the dedicated Mumbai staging project `zhzuvcwmwwmrxfgascah` was changed. The production database was not modified.

- Three clearly labelled, credential-less Auth placeholder owners (not sign-in accounts), three synthetic shops with fixture locations, three synthetic physical listings, and three category assignments.
- Anonymous and authenticated storefront reads are restricted by row-level policies to the exact fixture UUIDs and active/verified rows. Anonymous access is column-scoped: private profile, street address, digital-file, and payment/shipping credential fields remain inaccessible. No anonymous writes or real external integrations.
- Security-invoker marketplace statistics and category counts read only rows visible under RLS. Shop location view exposes only fixture city/state/country to anonymous storefront clients.
- Fixture artwork resolves to the current staging app origin and is explicitly blocked in production.
- All paginated feeds have a 12-second deadline; cached data stays visible on failure. Home bootstrap has an 18-second overall deadline and independently retryable shop/category sections. Optional statistics cannot replace the whole home shell.
- Order-derived ranking RPCs remain quarantined in Preview; the existing latest-products fallback is used. Checkout, actual seller/admin sign-ins, payments, shipping, messaging and mobile release remain unverified. No production approval is implied.

The schema/fixture migrations were applied directly to the dedicated staging project and are intentionally not in the shared production migrations directory.
