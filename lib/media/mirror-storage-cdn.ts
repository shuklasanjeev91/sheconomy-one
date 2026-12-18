import { isPublicCdnBucket } from '~/lib/media/cdn-url'
import { supabase } from '~/lib/supabase'

/**
 * Fire-and-forget: mirror a public Supabase object to S3/CloudFront.
 * Failures are ignored — Supabase remains the source of truth.
 */
export function scheduleStorageCdnMirror(bucket: string, path: string): void {
  const cleanBucket = bucket.replace(/^\/+|\/+$/g, '')
  const cleanPath = path.replace(/^\/+/, '')
  if (!cleanBucket || !cleanPath || !isPublicCdnBucket(cleanBucket)) return

  void supabase.functions
    .invoke('mirror-storage-object', {
      body: { bucket: cleanBucket, path: cleanPath },
    })
    .catch(() => {
      // Non-blocking — CDN catch-up via bulk sync if needed.
    })
}
