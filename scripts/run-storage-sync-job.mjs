#!/usr/bin/env node
/**
 * Wrapper: load creds from .tmp files, then run sync-storage-to-s3-local.mjs
 * Usage: node scripts/run-storage-sync-job.mjs post-media,cms-media
 */
import { readFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const buckets = process.argv[2]
if (!buckets) {
  console.error('Usage: node scripts/run-storage-sync-job.mjs bucket1,bucket2')
  process.exit(1)
}

const envFile = join(root, '.tmp/storage-sync-env.json')
const keyFile = join(root, '.tmp/cdn-mirror-key.json')
if (!existsSync(envFile) || !existsSync(keyFile)) {
  console.error('Missing .tmp/storage-sync-env.json or .tmp/cdn-mirror-key.json')
  process.exit(1)
}

const envJson = JSON.parse(readFileSync(envFile, 'utf8'))
const keyJson = JSON.parse(readFileSync(keyFile, 'utf8'))
const access = keyJson.AccessKey || keyJson

const env = {
  ...process.env,
  AWS_ACCESS_KEY_ID: access.AccessKeyId,
  AWS_SECRET_ACCESS_KEY: access.SecretAccessKey,
  AWS_SESSION_TOKEN: '',
  AWS_DEFAULT_REGION: 'ap-southeast-1',
  AWS_REGION: 'ap-southeast-1',
  SUPABASE_URL: envJson.prod_url,
  SUPABASE_SERVICE_ROLE_KEY: envJson.prod_service,
  S3_BUCKET: 'sheconomy',
  CONCURRENCY: process.env.CONCURRENCY || '8',
  SKIP_HEAD: '1',
  BUCKETS: buckets,
}
delete env.AWS_SESSION_TOKEN

const child = spawn(process.execPath, [join(root, 'scripts/sync-storage-to-s3-local.mjs')], {
  cwd: root,
  env,
  stdio: 'inherit',
})
child.on('exit', (code) => process.exit(code || 0))
