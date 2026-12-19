#!/usr/bin/env node
/**
 * Local Supabase → S3 sync via streaming download + aws s3 cp.
 * Resumes from `.tmp/local-sync-{bucket}.json` and merges `.tmp/edge-sync-*.json`.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional: BUCKETS, CONCURRENCY (default 4), SKIP_HEAD=1, S3_BUCKET
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, createWriteStream, unlinkSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const S3_BUCKET = process.env.S3_BUCKET || 'sheconomy'
const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'ap-southeast-1'
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 4))
const SKIP_HEAD = process.env.SKIP_HEAD !== '0'

const DEFAULT_BUCKETS = [
  'post-media',
  'post-images',
  'profile-avatars',
  'shop-images',
  'categories_media',
  'program-images',
  'program-media',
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
  'job-resumes',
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

function safe(bucket) {
  return bucket.replace(/[^a-zA-Z0-9_-]/g, '_')
}
function namesFile(bucket) {
  return `.tmp/storage-names-${safe(bucket)}.json`
}
function stateFile(bucket) {
  return `.tmp/local-sync-${safe(bucket)}.json`
}

function loadState(bucket) {
  const f = stateFile(bucket)
  let state = { done: [], fail: [] }
  if (existsSync(f)) {
    try {
      state = JSON.parse(readFileSync(f, 'utf8'))
    } catch {
      /* ignore */
    }
  }
  const edgeFile = `.tmp/edge-sync-${safe(bucket)}.json`
  if (existsSync(edgeFile)) {
    try {
      const edge = JSON.parse(readFileSync(edgeFile, 'utf8'))
      const set = new Set(state.done)
      for (const n of edge.done || []) {
        if (!set.has(n)) {
          state.done.push(n)
          set.add(n)
        }
      }
    } catch {
      /* ignore */
    }
  }
  return state
}

function saveState(bucket, state) {
  writeFileSync(stateFile(bucket), JSON.stringify({ done: state.done, fail: state.fail || [] }))
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, AWS_REGION: REGION, AWS_DEFAULT_REGION: REGION },
    })
    let err = ''
    child.stderr.on('data', (c) => {
      err += String(c)
    })
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(err.trim() || `${cmd} exit ${code}`))
    })
  })
}

async function headS3(key) {
  if (SKIP_HEAD) return false
  try {
    await run('aws', ['s3api', 'head-object', '--bucket', S3_BUCKET, '--key', key, '--region', REGION])
    return true
  } catch {
    return false
  }
}

async function downloadToFile(bucket, name, dest) {
  const enc = name
    .split('/')
    .map((p) => encodeURIComponent(p))
    .join('/')
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
  }
  let res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${enc}`, { headers })
  if (!res.ok) {
    res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/${bucket}/${enc}`, { headers })
  }
  if (!res.ok || !res.body) {
    throw new Error(`GET ${bucket}/${name} → ${res.status}`)
  }
  const contentType = res.headers.get('content-type') || 'application/octet-stream'
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
  return contentType
}

async function putFile(key, filePath, contentType) {
  await run('aws', [
    's3',
    'cp',
    filePath,
    `s3://${S3_BUCKET}/${key}`,
    '--region',
    REGION,
    '--content-type',
    contentType || 'application/octet-stream',
    '--cache-control',
    'public, max-age=31536000, immutable',
  ])
}

async function syncBucket(bucket) {
  if (!existsSync(namesFile(bucket))) throw new Error(`Missing ${namesFile(bucket)}`)
  const names = JSON.parse(readFileSync(namesFile(bucket), 'utf8'))
  const state = loadState(bucket)
  const doneSet = new Set(state.done)
  const pending = names.filter((n) => !doneSet.has(n))
  console.log(`[${bucket}] pending=${pending.length} already=${doneSet.size}`)

  let ok = 0
  let exists = 0
  let fail = 0
  let cursor = 0
  let lastSave = Date.now()

  async function syncOne(name) {
    const key = `${bucket}/${name}`
    if (await headS3(key)) {
      state.done.push(name)
      return 'exists'
    }
    const tmp = join(tmpdir(), `sc-sync-${randomBytes(8).toString('hex')}`)
    try {
      const contentType = await downloadToFile(bucket, name, tmp)
      await putFile(key, tmp, contentType)
    } finally {
      try {
        unlinkSync(tmp)
      } catch {
        /* ignore */
      }
    }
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
        else exists++
      } catch (error) {
        fail++
        state.fail = state.fail || []
        state.fail.push({ name, error: String(error?.message || error) })
        if (fail <= 30 || fail % 50 === 0) {
          console.error(`[${bucket}] FAIL ${name}: ${error?.message || error}`)
        }
        await sleep(200)
      }
      const doneN = ok + exists + fail
      if (doneN % 10 === 0 || Date.now() - lastSave > 15000) {
        saveState(bucket, state)
        lastSave = Date.now()
        console.log(
          `[${bucket}] progress ok=${ok} exists=${exists} fail=${fail} left=${pending.length - doneN}`,
        )
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
  saveState(bucket, state)
  console.log(`[${bucket}] done ok=${ok} exists=${exists} fail=${fail} total_done=${state.done.length}`)
  return { bucket, ok, exists, fail, total: state.done.length }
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
console.log('ALL_DONE')
