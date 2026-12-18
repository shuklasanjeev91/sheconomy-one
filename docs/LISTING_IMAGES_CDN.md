# Listing images CDN (Supabase → S3 → CloudFront)

> **Superseded by [MEDIA_CDN.md](./MEDIA_CDN.md)** for all public buckets.
> This note remains for listing-images history and the original sync script.

Marketplace listing photos upload to Supabase Storage bucket `listing-images`,
then mirror to **S3** `s3://sheconomy/listing-images/` so **CloudFront**
`https://dfasp73o8frrg.cloudfront.net/listing-images/...` can serve them at the edge.

## Why

- Legacy CS-Cart catalog files already lived on `s3://sheconomy` under `/images/...`
  and worked via CloudFront.
- New app uploads only went to Supabase. Paths under CloudFront `/listing-images/`
  returned **403** (object missing on S3), which showed blank PDP tiles.
- S3 also had no CORS; browsers on localhost / Vercel previews could fail certain loads.

## Current wiring

| Layer | Detail |
|---|---|
| Upload | Client → Supabase `listing-images` (auth + moderation unchanged) |
| Public URL | `getStoragePublicUrl` / `getListingImageUrl` prefer CloudFront |
| Fallback | `ListingMediaPreview` falls back to Supabase object URL on CF error |
| Mirror (new) | Edge function `mirror-listing-image` after each upload |
| Mirror (bulk) | `scripts/sync-listing-images-to-s3.mjs` |
| CDN | Distribution `E3OTMES9I9QEKP` → origin `sheconomy.s3.ap-southeast-1.amazonaws.com` |
| CORS | S3 bucket CORS `*` GET/HEAD + CloudFront response headers policy |

## Ops

### Bulk re-sync

```bash
# names list from storage.objects (or .tmp/listing-images-to-sync.json)
SUPABASE_URL=https://zsaqrrzwygzwrlzgymxk.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
CONCURRENCY=16 \
node scripts/sync-listing-images-to-s3.mjs
```

### Edge secrets (production + staging as needed)

```bash
npx supabase secrets set \
  AWS_ACCESS_KEY_ID=... \
  AWS_SECRET_ACCESS_KEY=... \
  AWS_REGION=ap-southeast-1 \
  S3_LISTING_IMAGES_BUCKET=sheconomy \
  --project-ref zsaqrrzwygzwrlzgymxk
```

IAM needs `s3:PutObject` (and ideally `s3:HeadObject`) on `arn:aws:s3:::sheconomy/listing-images/*`.

### Deploy function

```bash
npx supabase functions deploy mirror-listing-image --project-ref zsaqrrzwygzwrlzgymxk
```

Follow develop → staging → production for app/URL changes; S3/CloudFront is shared CDN.