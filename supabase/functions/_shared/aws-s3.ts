/**
 * Minimal AWS SigV4 helpers for S3 PutObject + presigned PUT.
 * Secrets: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION,
 * S3_MEDIA_BUCKET (default sheconomy).
 */

export const MEDIA_CDN_HOST = 'dfasp73o8frrg.cloudfront.net'

export function s3Config() {
  const accessKey = Deno.env.get('AWS_ACCESS_KEY_ID') || Deno.env.get('S3_ACCESS_KEY_ID') || ''
  const secretKey = Deno.env.get('AWS_SECRET_ACCESS_KEY') || Deno.env.get('S3_SECRET_ACCESS_KEY') || ''
  const region = Deno.env.get('AWS_REGION') || 'ap-southeast-1'
  const bucket =
    Deno.env.get('S3_MEDIA_BUCKET') ||
    Deno.env.get('S3_LISTING_IMAGES_BUCKET') ||
    'sheconomy'
  return { accessKey, secretKey, region, bucket }
}

export function encodeS3Key(key: string): string {
  return key
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/')
}

export function cloudFrontUrlForKey(key: string): string {
  return `https://${MEDIA_CDN_HOST}/${encodeS3Key(key)}`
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

async function sha256Hex(data: ArrayBuffer | Uint8Array | string) {
  const bytes =
    typeof data === 'string'
      ? new TextEncoder().encode(data)
      : data instanceof Uint8Array
        ? data
        : new Uint8Array(data)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function getSignatureKey(secret: string, dateStamp: string, region: string, service: string) {
  const kDate = await hmacSha256(new TextEncoder().encode('AWS4' + secret), dateStamp)
  const kRegion = await hmacSha256(kDate, region)
  const kService = await hmacSha256(kRegion, service)
  return hmacSha256(kService, 'aws4_request')
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Server-side PutObject (edge functions that already hold the bytes). */
export async function putObjectS3(key: string, body: Uint8Array, contentType: string): Promise<void> {
  const { accessKey, secretKey, region, bucket } = s3Config()
  if (!accessKey || !secretKey) {
    throw new Error('AWS credentials are not configured for media upload.')
  }

  const host = `${bucket}.s3.${region}.amazonaws.com`
  const encodedKey = encodeS3Key(key)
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
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')
  const signingKey = await getSignatureKey(secretKey, dateStamp, region, 's3')
  const signature = toHex(await hmacSha256(signingKey, stringToSign))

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

/**
 * Presigned PUT for direct browser/native upload to S3.
 * Client must send the same Content-Type header that was signed.
 */
export async function createPresignedPutUrl(opts: {
  key: string
  contentType: string
  expiresInSeconds?: number
}): Promise<{ uploadUrl: string; cloudfrontUrl: string; expiresIn: number }> {
  const { accessKey, secretKey, region, bucket } = s3Config()
  if (!accessKey || !secretKey) {
    throw new Error('AWS credentials are not configured for media upload.')
  }

  const expiresIn = Math.min(Math.max(opts.expiresInSeconds ?? 300, 60), 900)
  const host = `${bucket}.s3.${region}.amazonaws.com`
  const encodedKey = encodeS3Key(opts.key)
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`
  const credential = `${accessKey}/${credentialScope}`

  const signedHeaders = 'content-type;host'
  const query = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': credential,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': signedHeaders,
  })
  // AWS requires query params sorted by name for the canonical request.
  const canonicalQuery = [...query.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')

  const canonicalHeaders = `content-type:${opts.contentType}\nhost:${host}\n`
  const canonicalRequest = [
    'PUT',
    `/${encodedKey}`,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n')

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n')

  const signingKey = await getSignatureKey(secretKey, dateStamp, region, 's3')
  const signature = toHex(await hmacSha256(signingKey, stringToSign))

  const uploadUrl = `https://${host}/${encodedKey}?${canonicalQuery}&X-Amz-Signature=${signature}`
  return {
    uploadUrl,
    cloudfrontUrl: cloudFrontUrlForKey(opts.key),
    expiresIn,
  }
}
