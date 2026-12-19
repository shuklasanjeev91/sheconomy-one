/**
 * Shrink camera originals before the S3 PUT so new uploads are not 3–5 MB.
 * Failures fall back to the original bytes.
 */

import * as ImageManipulator from 'expo-image-manipulator'
import { Image, Platform } from 'react-native'

const MAX_LONG_EDGE = 1600
const SKIP_BELOW_BYTES = 350_000
const JPEG_QUALITY = 0.82

function isCompressibleImage(contentType: string): boolean {
  const mime = contentType.toLowerCase()
  if (!mime.startsWith('image/')) return false
  if (mime.includes('gif') || mime.includes('svg')) return false
  return true
}

function byteLength(body: Blob | ArrayBuffer | Uint8Array): number {
  if (body instanceof Blob) return body.size
  return body.byteLength
}

function toBlob(body: Blob | ArrayBuffer | Uint8Array, contentType: string): Blob {
  if (body instanceof Blob) return body
  const bytes = body instanceof Uint8Array ? body : new Uint8Array(body)
  return new Blob([bytes], { type: contentType })
}

async function uriForBody(
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<{ uri: string; revoke?: () => void }> {
  if (typeof Blob !== 'undefined' && body instanceof Blob && typeof URL !== 'undefined') {
    const uri = URL.createObjectURL(body)
    return { uri, revoke: () => URL.revokeObjectURL(uri) }
  }
  if (Platform.OS === 'web') {
    const blob = toBlob(body, contentType)
    const uri = URL.createObjectURL(blob)
    return { uri, revoke: () => URL.revokeObjectURL(uri) }
  }
  const blob = toBlob(body, contentType)
  const uri = URL.createObjectURL(blob)
  return { uri, revoke: () => URL.revokeObjectURL(uri) }
}

function readSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (error) => reject(error),
    )
  })
}

export async function compressUploadImage(
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<{ body: Blob | ArrayBuffer | Uint8Array; contentType: string }> {
  if (!isCompressibleImage(contentType)) {
    return { body, contentType }
  }

  const size = byteLength(body)
  let prepared: { uri: string; revoke?: () => void } | null = null
  try {
    prepared = await uriForBody(body, contentType)
    let width = 0
    let height = 0
    try {
      const dims = await readSize(prepared.uri)
      width = dims.width
      height = dims.height
    } catch {
      // Dimension probe can fail on some native URIs; still compress large files.
    }

    const longEdge = Math.max(width, height)
    if (size <= SKIP_BELOW_BYTES && (longEdge === 0 || longEdge <= MAX_LONG_EDGE)) {
      return { body, contentType }
    }

    const actions =
      longEdge > MAX_LONG_EDGE
        ? [
            width >= height
              ? { resize: { width: MAX_LONG_EDGE } }
              : { resize: { height: MAX_LONG_EDGE } },
          ]
        : []

    const result = await ImageManipulator.manipulateAsync(prepared.uri, actions, {
      compress: JPEG_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    })
    const compressed = await fetch(result.uri).then((res) => res.blob())
    if (!compressed.size || compressed.size >= size) {
      return { body, contentType }
    }
    return { body: compressed, contentType: 'image/jpeg' }
  } catch {
    return { body, contentType }
  } finally {
    prepared?.revoke?.()
  }
}
