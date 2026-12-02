# Catalog migrate / sync

Sellers open **Sync catalog** (`/vendor/catalog-sync`) to import products and keep
inventory updated from external stores.

## Supported sources

| Source | How sellers connect | Sync |
|--------|---------------------|------|
| Spreadsheet | CSV / Excel template upload | One-shot import |
| Shopify | Store domain + OAuth | Full import + webhooks + cron |
| WooCommerce | Store URL + REST consumer key/secret | Full import + cron |
| Magento 2 | Base URL + access token (+ store code) | Full import + cron |
| Amazon | LWA client id/secret, refresh token, seller id, marketplace id | Listings Items API + cron |
| Flipkart | Seller access token (+ optional seller id) | Listings API + cron |
| BigCommerce | Store hash + access token | Catalog API + cron |
| Etsy | API key + OAuth token + shop id | Active listings + cron |
| Other CMS | HTTPS JSON product feed URL (+ optional Bearer token) | Feed pull + cron |

Inbound only — SHEconomy does not push edits back to the source.

## Seller UI entry points

- Sidebar → **Sync catalog**
- My Shop → **Sync catalog (Shopify, Amazon…)**
- Products → **Sync catalog**

Each tab includes step-by-step instructions above the credential form.

## Edge functions

- `catalog-oauth-start` / `catalog-oauth-callback` — Shopify OAuth
- `catalog-connect` — Woo / Magento / Amazon / Flipkart / BigCommerce / Etsy / custom feed
- `catalog-sync-run` — manual Sync now
- `catalog-webhook-shopify` — Shopify product/inventory webhooks
- `catalog-sync-cron` — ~15 minute poller
- `catalog-disconnect` — pause / resume / disconnect

## Secrets

| Secret | Used for |
|--------|----------|
| `SHOPIFY_API_KEY` / `SHOPIFY_API_SECRET` | Shopify OAuth + webhook HMAC |
| `CATALOG_TOKEN_ENCRYPTION_KEY` | Encrypt tokens at rest (or reuse `CALENDAR_TOKEN_ENCRYPTION_KEY`) |
| `CATALOG_SHOPIFY_OAUTH_CALLBACK_URL` | Optional OAuth callback override |
| `EXPO_PUBLIC_WEB_APP_URL` | Post-OAuth redirect host |
| `NOTIFICATION_CRON_SECRET` | Cron auth for `catalog-sync-cron` |
| `AMAZON_LWA_TOKEN_URL` | Optional LWA endpoint override |
| `FLIPKART_API_BASE` | Optional Flipkart API host override |

## Custom JSON feed shape

```json
{
  "products": [
    {
      "id": "sku-1",
      "title": "Cotton kurta",
      "description": "…",
      "price": 1299,
      "stock": 25,
      "images": ["https://cdn.example.com/kurta.jpg"]
    }
  ]
}
```

An array at the root is also accepted.
