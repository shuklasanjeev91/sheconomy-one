#!/usr/bin/env node
/**
 * Mirror Supabase public storage buckets → s3://sheconomy/{bucket}/…
 * so CloudFront (dfasp73o8frrg.cloudfront.net) can serve them.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/sync-supabase-storage-to-s3.mjs
 *
 * Optional:
 *   BUCKETS=post-media,post-images,profile-avatars
 *   NAMES_FILE=.tmp/storage-names-{bucket}.json   (array of object names)
 *   S3_BUCKET=sheconomy
 *   CONCURRENCY=12
 *   LIST_FROM_API=1   (list via Storage API when NAMES_FILE missing)
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(
  /\/$/,
  '',
)
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || ''
const S3_BUCKET = process.env.S3_BUCKET || 'sheconomy'
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 12))
const LIST_FROM_API = process.env.LIST_FROM_API === '1' || process.env.LIST_FROM_API === 'true'

/** Default priority order (hot paths first). */
const DEFAULT_BUCKETS = [
  'post-media',
  'post-images',
  'profile-avatars',
  'shop-images',
  'shop-media',
  'categories_media',
  'digital-products',
  'user-avatars',
  'Promotion&Discount',
  'program-images',
  'program-media',
  'listing-images',
  'sheconomy-logo',
  'sale-event-banners',
  'cms-media',
  'group-images',
  'post-videos',
  'status-media',
  'companypages-logos',
  'company-covers',
  'sheconomy-banner',
  'social-media-icon',
  'placeholders',
  'listing-review',
  'businesspage',
  'recordings',
  'cs-cart',
  'chat-files',
  'cms-private',
  'gender-verification-images',
  'listing-compliance',
  'meeting-backgrounds',
  'meeting-recordings',
  'shop-gst-documents',
  'shop-kyc-documents',
  'visual-previews',
]

const BUCKETS = (process.env.BUCKETS || DEFAULT_BUCKETS.join(','))
  .split(',')
  .map((b) => b.trim())
  .filter(Boolean)

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

mkdirSync('.tmp', { recursive: true })

function namesFileFor(bucket) {
  return process.env.NAMES_FILE || `.tmp/storage-names-${bucket.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`
}

function stateFileFor(bucket) {
  return process.env.STATE_FILE || `.tmp/storage-sync-${bucket.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`
}

function loadNames(bucket) {
  const file = namesFileFor(bucket)
  if (existsSync(file)) {
    return JSON.parse(readFileSync(file, 'utf8'))
  }
  if (!LIST_FROM_API) {
    throw new Error(
      `Missing ${file} — export object names or set LIST_FROM_API=1`,
    )
  }
  return null
}

function loadState(bucket) {
  const file = stateFileFor(bucket)
  if (!existsSync(file)) return { done: [], fail: [] }
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return { done: [], fail: [] }
  }
}

function saveState(bucket, state) {
  writeFileSync(stateFileFor(bucket), JSON.stringify(state))
}

async function listAllNames(bucket) {
  const names = []
  const queue = ['']
  while (queue.length) {
    const prefix = queue.shift()
    let offset = 0
    for (;;) {
      const url = new URL(`${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(bucket)}`)
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          // Storage API requires `prefix` (empty string for bucket root).
          prefix: prefix ?? '',
          limit: 1000,
          offset,
        }),
      })
      if (!res.ok) {
        throw new Error(`list ${bucket} prefix=${prefix} → ${res.status}`)
      }
      const rows = await res.json()
      if (!Array.isArray(rows) || rows.length === 0) break
      for (const row of rows) {
        const name = row.name
        if (!name) continue
        const full = prefix ? `${prefix.replace(/\/?$/, '/')}${name}` : name
        // Folders often appear as id without metadata; treat as prefix.
        if (row.id == null && !row.metadata) {
          queue.push(full.endsWith('/') ? full : `${full}/`)
        } else {
          names.push(full)
        }
      }
      if (rows.length < 1000) break
      offset += rows.length
    }
  }
  writeFileSync(namesFileFor(bucket), JSON.stringify(names))
  return names
}

async function headS3(key) {
  return new Promise((resolve) => {
    const child = spawn(
      'aws',
      ['s3api', 'head-object', '--bucket', S3_BUCKET, '--key', key],
      { stdio: ['ignore', 'ignore', 'ignore'] },
    )
    child.on('close', (code) => resolve(code === 0))
  })
}

async function putS3(key, body, contentType) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'aws',
      [
        's3',
        'cp',
        '-',
        `s3://${S3_BUCKET}/${key}`,
        '--content-type',
        contentType || 'application/octet-stream',
        '--cache-control',
        'public, max-age=31536000, immutable',
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    )
    let err = ''
    child.stderr.on('data', (chunk) => {
      err += String(chunk)
    })
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(err.trim() || `aws s3 cp exit ${code}`))
    })
    child.stdin.write(body)
    child.stdin.end()
  })
}

async function fetchObject(bucket, name) {
  const enc = name
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  const url = `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${enc}`
  const res = await fetch(url, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
  })
  if (!res.ok) {
    throw new Error(`GET ${bucket}/${name} → ${res.status}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  const contentType = res.headers.get('content-type') || 'application/octet-stream'
  return { buf, contentType }
}

async function syncBucket(bucket) {
  let names = loadNames(bucket)
  if (!names) {
    console.log(`[${bucket}] listing via Storage API…`)
    names = await listAllNames(bucket)
  }
  const state = loadState(bucket)
  const doneSet = new Set(state.done)
  const pending = names.filter((n) => !doneSet.has(n))
  console.log(
    `[${bucket}] → s3://${S3_BUCKET}/${bucket}/ pending=${pending.length} already=${doneSet.size}`,
  )

  let ok = 0
  let fail = 0
  let exists = 0
  let skip = 0
  let cursor = 0

  async function syncOne(name) {
    const key = `${bucket}/${name}`
    if (state.done.includes(name)) return 'skip'
    if (await headS3(key)) {
      state.done.push(name)
      return 'exists'
    }
    const { buf, contentType } = await fetchObject(bucket, name)
    await putS3(key, buf, contentType)
    state.done.push(name)
    return 'ok'
  }

  async function worker() {
    while (cursor < pending.length) {
      const i = cursor++
      const name = pending[i]
      try {
        const result = await syncOne(name)
        if (result === 'ok') ok++
        else if (result === 'exists') exists++
        else skip++
        if ((ok + exists + fail) % 25 === 0) {
          saveState(bucket, state)
          console.log(
            `[${bucket}] progress ok=${ok} exists=${exists} fail=${fail} skip=${skip} last=${name}`,
          )
        }
      } catch (error) {
        fail++
        state.fail = state.fail || []
        state.fail.push({ name, error: String(error?.message || error) })
        if (fail <= 20 || fail % 25 === 0) {
          console.error(`[${bucket}] FAIL ${name}: ${error?.message || error}`)
        }
        await sleep(200)
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
  saveState(bucket, state)
  console.log(
    `[${bucket}] done ok=${ok} exists=${exists} fail=${fail} skip=${skip} total_done=${state.done.length}`,
  )
  return { bucket, ok, exists, fail, skip, total: state.done.length }
}

const results = []
for (const bucket of BUCKETS) {
  try {
    results.push(await syncBucket(bucket))
  } catch (error) {
    console.error(`[${bucket}] aborted: ${error?.message || error}`)
    results.push({ bucket, error: String(error?.message || error) })
  }
}

console.log('summary', JSON.stringify(results, null, 2))
