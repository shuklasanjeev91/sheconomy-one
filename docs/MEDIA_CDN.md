# Public media CDN (Supabase → S3 → CloudFront)

Public Supabase Storage objects are mirrored to **S3** `s3://sheconomy/{bucket}/…`
and served from **CloudFront** `https://dfasp73o8frrg.cloudfront.net/{bucket}/…`.

Uploads still go to Supabase (auth, RLS, moderation). The app prefers CloudFront
URLs and falls back to Supabase public object URLs on load errors.

Private / sensitive buckets stay on Supabase signed URLs only:
`chat-files`, `shop-kyc-documents`, `shop-gst-documents`, `meeting-recordings`,
`meeting-backgrounds`, `listing-compliance`, `visual-previews`, `cms-private`,
`gender-verification-images`.

## Wiring

| Layer | Detail |
|---|---|
| Upload | Client → Supabase Storage |
| Public URL | [`getStoragePublicUrl`](../lib/supabase/storage-upload.ts) / [`rewriteSupabasePublicUrlToCdn`](../lib/media/cdn-url.ts) |
| Image component | [`components/ui/Image.tsx`](../components/ui/Image.tsx) rewrites + one-shot Supabase fallback |
| Mirror (new) | Edge function `mirror-storage-object` after each public upload |
| Mirror (legacy) | `mirror-listing-image` still accepts `{ path }` for listing-images |
| Mirror (bulk) | [`scripts/sync-supabase-storage-to-s3.mjs`](../scripts/sync-supabase-storage-to-s3.mjs) |
| CDN | Distribution → origin `sheconomy.s3.ap-southeast-1.amazonaws.com` |

Allowlist of public buckets: `PUBLIC_CDN_BUCKETS` in [`lib/media/cdn-url.ts`](../lib/media/cdn-url.ts).

## Ops

### Bulk sync (production storage → shared S3)

```bash
SUPABASE_URL=https://zsaqrrzwygzwrlzgymxk.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=... \
LIST_FROM_API=1 \
CONCURRENCY=16 \
node scripts/sync-supabase-storage-to-s3.mjs

# Or a subset:
BUCKETS=post-media,post-images,profile-avatars LIST_FROM_API=1 \
  node scripts/sync-supabase-storage-to-s3.mjs
```

Resume state: `.tmp/storage-sync-{bucket}.json`.

Legacy listing-only script still works: `scripts/sync-listing-images-to-s3.mjs`.

### Edge secrets (dev → staging → production)

```bash
npx supabase secrets set \
  AWS_ACCESS_KEY_ID=... \
  AWS_SECRET_ACCESS_KEY=... \
  AWS_REGION=ap-southeast-1 \
  S3_MEDIA_BUCKET=sheconomy \
  --project-ref gltdpaejvweihkpvfozd

npx supabase functions deploy mirror-storage-object --project-ref gltdpaejvweihkpvfozd
# then staging + production refs
```

IAM needs `s3:PutObject` / `s3:HeadObject` on `arn:aws:s3:::sheconomy/*`.

### App promote

Follow develop → staging → main for URL/Image changes. S3/CloudFront is shared.
See also [LISTING_IMAGES_CDN.md](./LISTING_IMAGES_CDN.md) (listing-images history).
