/**
 * Issue a short-lived S3 presigned PUT URL so clients upload media
 * directly to AWS (served via CloudFront). No Supabase Storage write.
 *
 * Body: { bucket: string, path: string, contentType: string }
 * Auth: Bearer JWT (verify_jwt = true)
 *
 * Secrets: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, S3_MEDIA_BUCKET
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { createPresignedPutUrl } from '../_shared/aws-s3.ts'

const ALLOWED_BUCKETS = new Set([
  'businesspage',
  'categories_media',
  'chat-files',
  'cms-media',
  'cms-private',
  'company-covers',
  'companypages-logos',
  'cs-cart',
  'digital-products',
  'gender-verification-images',
  'group-images',
  'job-resumes',
  'listing-compliance',
  'listing-images',
  'listing-review',
  'meeting-backgrounds',
  'meeting-recordings',
  'placeholders',
  'post-images',
  'post-media',
  'post-videos',
  'profile-avatars',
  'program-images',
  'program-media',
  'Promotion&Discount',
  'recordings',
  'sale-event-banners',
  'sheconomy-banner',
  'sheconomy-logo',
  'shop-gst-documents',
  'shop-images',
  'shop-kyc-documents',
  'shop-media',
  'social-media-icon',
  'status-media',
  'user-avatars',
  'visual-previews',
])

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

function pathAllowedForUser(bucket: string, path: string, userId: string): boolean {
  if (!path || path.includes('..') || path.startsWith('/') || path.length > 1024) return false
  if (path.startsWith(`${userId}/`)) return true
  if (path.includes(`/${userId}/`) || path.includes(`/${userId}-`)) return true
  // Ops / CMS / category artwork (authenticated admin screens).
  if (
    bucket === 'categories_media' ||
    bucket === 'cms-media' ||
    bucket === 'placeholders' ||
    bucket === 'sheconomy-logo' ||
    bucket === 'sheconomy-banner' ||
    bucket === 'sale-event-banners' ||
    bucket === 'social-media-icon'
  ) {
    return true
  }
  return false
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Missing authorization' }, 401)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    if (!supabaseUrl || !anonKey) {
      return json({ error: 'Supabase env missing' }, 500)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser()
    if (userError || !user?.id) {
      return json({ error: 'Unauthorized' }, 401)
    }

    const body = (await req.json()) as {
      bucket?: string
      path?: string
      contentType?: string
    }
    const bucket = String(body.bucket || '').replace(/^\/+|\/+$/g, '')
    let objectPath = String(body.path || '').replace(/^\/+/, '')
    if (bucket && objectPath.startsWith(`${bucket}/`)) {
      objectPath = objectPath.slice(bucket.length + 1)
    }
    const contentType = String(body.contentType || 'application/octet-stream').trim() || 'application/octet-stream'

    if (!bucket || !ALLOWED_BUCKETS.has(bucket)) {
      return json({ error: `Bucket not allowed: ${bucket || '(empty)'}` }, 400)
    }
    if (!pathAllowedForUser(bucket, objectPath, user.id)) {
      return json({ error: 'Path not allowed for this user' }, 403)
    }
    if (!contentType.includes('/') || contentType.length > 128) {
      return json({ error: 'Invalid content type' }, 400)
    }

    const s3Key = `${bucket}/${objectPath}`
    const signed = await createPresignedPutUrl({
      key: s3Key,
      contentType,
      expiresInSeconds: 300,
    })

    return json({
      ok: true,
      bucket,
      path: objectPath,
      uploadUrl: signed.uploadUrl,
      publicUrl: signed.cloudfrontUrl,
      cloudfront: signed.cloudfrontUrl,
      expiresIn: signed.expiresIn,
    })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500)
  }
})
