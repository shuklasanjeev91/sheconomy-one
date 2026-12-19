import { uploadDirectToS3 } from '~/lib/media/s3-direct-upload'

export type UploadProgressHandler = (percent: number) => void

export type UploadBody = Blob | ArrayBuffer | Uint8Array

/**
 * Upload with byte progress on web (XHR → S3 presigned PUT).
 * Native uses fetch PUT to the same CloudFront-backed S3 object.
 * Does **not** write to Supabase Storage.
 */
export async function uploadBlobWithProgress(
  bucket: string,
  path: string,
  data: UploadBody,
  contentType: string,
  options?: { upsert?: boolean; onProgress?: UploadProgressHandler },
): Promise<{ error: string | null }> {
  const size =
    data instanceof Blob
      ? data.size
      : data instanceof Uint8Array
        ? data.byteLength
        : data.byteLength
  if (size <= 0) {
    return {
      error:
        data instanceof Blob
          ? 'Could not read media bytes for upload. Try picking the file again.'
          : 'Image data is empty.',
    }
  }

  const { error } = await uploadDirectToS3({
    bucket,
    path,
    body: data,
    contentType,
    onProgress: options?.onProgress,
  })
  return { error }
}

export async function uploadFilesWithAggregateProgress<T extends { mimeType: string }>(
  files: T[],
  uploadOne: (file: T, onFileProgress: UploadProgressHandler) => Promise<{ error: string | null }>,
  onProgress?: UploadProgressHandler,
) {
  if (!files.length) return { error: null as string | null }

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]
    const { error } = await uploadOne(file, (filePercent) => {
      const overall = Math.round(((index + filePercent / 100) / files.length) * 100)
      onProgress?.(overall)
    })
    if (error) return { error }
  }

  onProgress?.(100)
  return { error: null as string | null }
}
