# Media CDN (CloudFront-only upload + delivery)

**Uploads** go directly to **S3** via a short-lived presigned PUT from the
`media-upload-url` edge function. **Delivery** is always CloudFront
`https://dfasp73o8frrg.cloudfront.net/{bucket}/…`.

The app does **not** write or read media from Supabase Storage for new uploads.
Supabase Auth still gates who may request a presigned URL.

Display sizes: cards, avatars, and galleries request `/api/image?u=<cloudfront>&w=<edge>`
so the browser/native client downloads a resized JPEG/PNG instead of the camera
original. The optimizer only fetches `dfasp73o8frrg.cloudfront.net`. If resize
fails it 302s back to the original CloudFront object. New image uploads are
compressed toward a 1600px long edge before the S3 PUT.

## Flow

1. Client (signed in) → `media-upload-url` `{ bucket, path, contentType }`
2. Edge function validates JWT + path ownership → returns `{ uploadUrl, publicUrl }`
3. Client `PUT`s bytes to S3 (`uploadUrl`) with progress on web
4. Client stores / displays `publicUrl` (CloudFront)

Client helpers: [`lib/media/s3-direct-upload.ts`](../lib/media/s3-direct-upload.ts),
[`uploadBlobWithProgress`](../lib/supabase/storage-upload-progress.ts).

## Ops

### Edge secrets (develop → staging → production)

```bash
npx supabase secrets set \
  AWS_ACCESS_KEY_ID=... \
  AWS_SECRET_ACCESS_KEY=... \
  AWS_REGION=ap-southeast-1 \
  S3_MEDIA_BUCKET=sheconomy \
  --project-ref gltdpaejvweihkpvfozd

npx supabase functions deploy media-upload-url --project-ref gltdpaejvweihkpvfozd
```

IAM needs `s3:PutObject` (and optional `s3:DeleteObject`) on `arn:aws:s3:::sheconomy/*`.

S3 bucket CORS must allow `PUT` from app origins (localhost + production domains)
with `Content-Type` header.

### Legacy bulk sync

Existing objects still in Supabase can be copied once with
[`scripts/sync-supabase-storage-to-s3.mjs`](../scripts/sync-supabase-storage-to-s3.mjs).
New uploads do not need mirroring.

Promote app changes develop → staging → main.
