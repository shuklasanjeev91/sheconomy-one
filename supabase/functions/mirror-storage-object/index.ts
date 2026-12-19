/**
 * Mirror a public Supabase Storage object to s3://sheconomy/{bucket}/…
 * so CloudFront (dfasp73o8frrg.cloudfront.net) can serve it.
 *
 * Body: { bucket: string, path: string }
 *
 * Secrets: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, optional AWS_REGION,
 * S3_MEDIA_BUCKET / S3_LISTING_IMAGES_BUCKET (default sheconomy).
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

const S3_BUCKET =
  Deno.env.get('S3_MEDIA_BUCKET') ||
  Deno.env.get('S3_LISTING_IMAGES_BUCKET') ||
  'sheconomy'
const REGION = Deno.env.get('AWS_REGION') || 'ap-southeast-1'
const CDN_HOST = 'dfasp73o8frrg.cloudfront.net'

/** Every storage bucket may be mirrored — client delivery is CloudFront-only. */
const PUBLIC_CDN_BUCKETS = new Set([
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

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key instanceof Uint8Array ? key : new Uint8Array(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data))
}

async function sha256Hex(data: ArrayBuffer | Uint8Array) {
  const hash = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function getSignatureKey(secret: string, dateStamp: string, region: string, service: string) {
  const kDate = await hmacSha256(new TextEncoder().encode('AWS4' + secret), dateStamp)
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  return hmacSha256(kService, 'aws4_request')
}

async function putObjectS3(key: string, body: Uint8Array, contentType: string) {
  const accessKey = Deno.env.get('AWS_ACCESS_KEY_ID') || Deno.env.get('S3_ACCESS_KEY_ID')
  const secretKey = Deno.env.get('AWS_SECRET_ACCESS_KEY') || Deno.env.get('S3_SECRET_ACCESS_KEY')
  if (!accessKey || !secretKey) {
    throw new Error('AWS credentials are not configured for CDN mirror.')
  }

  const host = `${S3_BUCKET}.s3.${REGION}.amazonaws.com`
  const encodedKey = key
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  const url = `https://${host}/${encodedKey}`
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const payloadHash = await sha256Hex(body)
  const canonicalHeaders =
    `cache-control:public, max-age=31536000, immutable\n` +
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`
  const signedHeaders = 'cache-control;content-type;host;x-amz-content-sha256;x-amz-date'
  const canonicalRequest = [
    'PUT',
    `/${encodedKey}`,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')
  const credentialScope = `${dateStamp}/${REGION}/s3/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(new TextEncoder().encode(canonicalRequest)),
  ].join('\n')
  const signingKey = await getSignatureKey(secretKey, dateStamp, REGION, 's3')
  const signature = [...new Uint8Array(await hmacSha256(signingKey, stringToSign))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Type': contentType,
      Host: host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`S3 PUT ${res.status}: ${text.slice(0, 240)}`)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  try {
    const body = (await req.json()) as { bucket?: string; path?: string }
    const bucket = String(body.bucket || '')
      .replace(/^\/+|\/+$/g, '')
    let objectPath = String(body.path || '')
      .replace(/^\/+/, '')
    if (bucket && objectPath.startsWith(`${bucket}/`)) {
      objectPath = objectPath.slice(bucket.length + 1)
    }
    // Back-compat with mirror-listing-image callers that only sent { path }.
    const resolvedBucket = bucket || 'listing-images'
    if (resolvedBucket === 'listing-images') {
      objectPath = objectPath.replace(/^listing-images\//, '')
    }

    if (!resolvedBucket || !objectPath || objectPath.includes('..')) {
      return json({ error: 'Invalid bucket or path' }, 400)
    }
    if (!PUBLIC_CDN_BUCKETS.has(resolvedBucket)) {
      return json({ error: `Bucket not allowlisted for CDN mirror: ${resolvedBucket}` }, 400)
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!supabaseUrl || !serviceKey) {
      return json({ error: 'Supabase service credentials missing' }, 500)
    }

    const supabase = createClient(supabaseUrl, serviceKey)
    const { data, error } = await supabase.storage.from(resolvedBucket).download(objectPath)
    if (error || !data) {
      return json({ error: error?.message || 'Object not found in Supabase' }, 404)
    }

    const bytes = new Uint8Array(await data.arrayBuffer())
    const contentType = data.type || 'application/octet-stream'
    const s3Key = `${resolvedBucket}/${objectPath}`
    await putObjectS3(s3Key, bytes, contentType)

    return json({
      ok: true,
      bucket: resolvedBucket,
      path: objectPath,
      cloudfront: `https://${CDN_HOST}/${s3Key}`,
    })
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 500)
  }
})
