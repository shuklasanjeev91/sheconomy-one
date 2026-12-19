/**
 * Direct-to-S3 media upload (CloudFront delivery).
 * 1) Ask edge function `media-upload-url` for a presigned PUT
 * 2) PUT bytes to S3
 * Never writes to Supabase Storage.
 */

import { Platform } from 'react-native'

import { compressUploadImage } from '~/lib/media/compress-upload-image'
import { toCdnPublicUrl } from '~/lib/media/cdn-url'
import { supabase } from '~/lib/supabase/client'
import type { UploadProgressHandler } from '~/lib/supabase/storage-upload-progress'
import { toUserFacingError } from '~/lib/errors/user-facing'

const NATIVE_UPLOAD_TIMEOUT_MS = 120_000

export type S3DirectUploadResult = {
  path: string
  publicUrl: string
}

type PresignResponse = {
  ok?: boolean
  uploadUrl?: string
  publicUrl?: string
  cloudfront?: string
  path?: string
  error?: string
}

async function requestPresignedPut(
  bucket: string,
  path: string,
  contentType: string,
): Promise<{ uploadUrl: string; publicUrl: string; path: string }> {
  const { data, error } = await supabase.functions.invoke('media-upload-url', {
    body: { bucket, path, contentType },
  })
  if (error) {
    throw new Error(error.message || 'Could not prepare upload.')
  }
  const payload = (data ?? {}) as PresignResponse
  if (!payload.uploadUrl) {
    throw new Error(payload.error || 'Upload URL missing from server.')
  }
  const publicUrl =
    payload.publicUrl ||
    payload.cloudfront ||
    toCdnPublicUrl(bucket, path)
  return {
    uploadUrl: payload.uploadUrl,
    publicUrl,
    path: payload.path || path,
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

async function putToS3(
  uploadUrl: string,
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
  onProgress?: UploadProgressHandler,
): Promise<void> {
  // Web: XHR for upload progress.
  if (Platform.OS === 'web' && typeof XMLHttpRequest !== 'undefined') {
    const blob =
      body instanceof Blob
        ? body
        : new Blob([body instanceof Uint8Array ? body : new Uint8Array(body)], {
            type: contentType,
          })

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', uploadUrl)
      xhr.setRequestHeader('Content-Type', contentType)
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress?.(100)
          resolve()
          return
        }
        reject(new Error(xhr.responseText || `Upload failed (${xhr.status})`))
      }
      xhr.onerror = () => reject(new Error('Upload failed'))
      xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and try again.'))
      xhr.timeout = NATIVE_UPLOAD_TIMEOUT_MS
      xhr.send(blob)
    })
    return
  }

  // Native: fetch PUT (no byte progress).
  onProgress?.(0)
  const payload =
    body instanceof Blob
      ? body
      : body instanceof Uint8Array
        ? body
        : new Uint8Array(body)

  const res = await withTimeout(
    fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: payload as BodyInit,
    }),
    NATIVE_UPLOAD_TIMEOUT_MS,
    'Upload timed out. Check your connection and try again.',
  )
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(text.slice(0, 200) || `Upload failed (${res.status})`)
  }
  onProgress?.(100)
}

/** Upload bytes straight to S3; returns CloudFront public URL. */
export async function uploadDirectToS3(opts: {
  bucket: string
  path: string
  body: Blob | ArrayBuffer | Uint8Array
  contentType: string
  onProgress?: UploadProgressHandler
}): Promise<{ data: S3DirectUploadResult | null; error: string | null }> {
  try {
    onProgress?.(0)
    const compressed = await compressUploadImage(opts.body, opts.contentType)
    const signed = await requestPresignedPut(opts.bucket, opts.path, compressed.contentType)
    await putToS3(signed.uploadUrl, compressed.body, compressed.contentType, opts.onProgress)
    return {
      data: { path: signed.path, publicUrl: signed.publicUrl },
      error: null,
    }
  } catch (error) {
    onProgress?.(0)
    return {
      data: null,
      error: toUserFacingError(error, 'Upload failed.'),
    }
  }
}

/** Presign only — for streaming uploads (e.g. expo-file-system uploadAsync). */
export async function getDirectS3UploadTarget(
  bucket: string,
  path: string,
  contentType: string,
): Promise<{ uploadUrl: string; publicUrl: string; path: string; error: string | null }> {
  try {
    const signed = await requestPresignedPut(bucket, path, contentType)
    return { ...signed, error: null }
  } catch (error) {
    return {
      uploadUrl: '',
      publicUrl: '',
      path,
      error: toUserFacingError(error, 'Could not prepare upload.'),
    }
  }
}
