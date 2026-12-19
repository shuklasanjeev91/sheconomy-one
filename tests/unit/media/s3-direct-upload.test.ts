import { describe, expect, it } from 'vitest'

import { toCdnPublicUrl } from '~/lib/media/cdn-url'

describe('s3 direct upload URL shape', () => {
  it('builds the CloudFront URL clients store after a direct S3 PUT', () => {
    expect(toCdnPublicUrl('listing-images', 'user/shops/s1/listings/a.jpg')).toBe(
      'https://dfasp73o8frrg.cloudfront.net/listing-images/user/shops/s1/listings/a.jpg',
    )
    expect(toCdnPublicUrl('chat-files', 'chat/c1/u1-photo.jpg')).toBe(
      'https://dfasp73o8frrg.cloudfront.net/chat-files/chat/c1/u1-photo.jpg',
    )
  })
})
