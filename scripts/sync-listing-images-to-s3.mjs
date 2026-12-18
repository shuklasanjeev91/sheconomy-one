#!/usr/bin/env node
/**
 * Mirror Supabase public `listing-images` objects → s3://sheconomy/listing-images/
 * so CloudFront (dfasp73o8frrg.cloudfront.net) can serve them.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/sync-listing-images-to-s3.mjs
 *
 * Optional:
 *   NAMES_FILE=.tmp/listing-images-to-sync.json
 *   S3_BUCKET=sheconomy
 *   CONCURRENCY=12
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '').replace(
  /\/$/,
  '',
)
const SERVICE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || ''
const S3_BUCKET = process.env.S3_BUCKET || 'sheconomy'
const PREFIX = 'listing-images'
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 12))
const NAMES_FILE = process.env.NAMES_FILE || '.tmp/listing-images-to-sync.json'
const STATE_FILE = process.env.STATE_FILE || '.tmp/listing-images-s3-sync-state.json'

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Need SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

function loadNames() {
  if (existsSync(NAMES_FILE)) {
    return JSON.parse(readFileSync(NAMES_FILE, 'utf8'))
  }
  throw new Error(`Missing ${NAMES_FILE} — export object names first`)
}

function loadState() {
  if (!existsSync(STATE_FILE)) return { done: [], fail: [] }
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return { done: [], fail: [] }
  }
}

function saveState(state) {
  writeFileSync(STATE_FILE, JSON.stringify(state))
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

async function fetchObject(name) {
  const enc = name
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  const url = `${SUPABASE_URL}/storage/v1/object/public/${PREFIX}/${enc}`
  const res = await fetch(url, {
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
    },
  })
  if (!res.ok) {
    throw new Error(`GET ${name} → ${res.status}`)
  }
  const buf = Buffer.from(await res.arrayBuffer())
  const contentType = res.headers.get('content-type') || 'application/octet-stream'
  return { buf, contentType }
}

async function syncOne(name, state) {
  const key = `${PREFIX}/${name}`
  if (state.done.includes(name)) return 'skip'
  if (await headS3(key)) {
    state.done.push(name)
    return 'exists'
  }
  const { buf, contentType } = await fetchObject(name)
  await putS3(key, buf, contentType)
  state.done.push(name)
  return 'ok'
}

const names = loadNames()
const state = loadState()
const doneSet = new Set(state.done)
const pending = names.filter((n) => !doneSet.has(n))
console.log(`sync listing-images → s3://${S3_BUCKET}/${PREFIX}/ pending=${pending.length} already=${doneSet.size}`)

let ok = 0
let fail = 0
let exists = 0
let skip = 0
let cursor = 0

async function worker() {
  while (cursor < pending.length) {
    const i = cursor++
    const name = pending[i]
    try {
      const result = await syncOne(name, state)
      if (result === 'ok') ok++
      else if (result === 'exists') exists++
      else skip++
      if ((ok + exists + fail) % 25 === 0) {
        saveState(state)
        console.log(`progress ok=${ok} exists=${exists} fail=${fail} skip=${skip} last=${name}`)
      }
    } catch (error) {
      fail++
      state.fail = state.fail || []
      state.fail.push({ name, error: String(error?.message || error) })
      if (fail <= 20 || fail % 25 === 0) {
        console.error(`FAIL ${name}: ${error?.message || error}`)
      }
      await sleep(200)
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
saveState(state)
console.log(`done ok=${ok} exists=${exists} fail=${fail} skip=${skip} total_done=${state.done.length}`)
