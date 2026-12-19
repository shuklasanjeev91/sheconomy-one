/**
 * Legacy no-op. Uploads go directly to S3 / CloudFront via `media-upload-url`;
 * there is nothing left to mirror from Supabase Storage.
 */
export function scheduleStorageCdnMirror(_bucket: string, _path: string): void {
  // intentionally empty
}
