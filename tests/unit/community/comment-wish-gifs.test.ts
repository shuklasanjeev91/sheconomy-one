import { describe, expect, it } from 'vitest'

import {
  commentDraftVisibleText,
  composeCommentDraft,
  detectWishIntent,
  extractCommentGifUrls,
  mergeCommentWithGif,
  shouldShowWishGifs,
  stripCommentGifUrls,
  wishGifSearchQuery,
} from '~/community/lib/comment-wish-gifs'

describe('comment wish gifs', () => {
  it('detects congratulations while typing', () => {
    expect(
      detectWishIntent({
        draftText: 'congrats on the launch',
        postType: 'text',
      }),
    ).toBe('congratulations')
  })

  it('shows GIFs on celebration posts and wish drafts', () => {
    expect(shouldShowWishGifs({ postType: 'celebration' })).toBe(true)
    expect(shouldShowWishGifs({ draftText: 'happy birthday Maya' })).toBe(true)
    expect(shouldShowWishGifs({ draftText: 'hi' })).toBe(false)
  })

  it('grounds gif search in the event/celebration title', () => {
    expect(
      wishGifSearchQuery({
        draftText: 'congrats',
        celebrationTitle: 'Founder Circle launch',
      }),
    ).toMatch(/congratulations.*Founder Circle launch/i)
  })

  it('merges and strips gif urls from comment bodies', () => {
    const gif = 'https://i.giphy.com/l0MYt5jPR6QX5pnqM.gif'
    const merged = mergeCommentWithGif('So proud of you!', gif)
    expect(merged).toContain('So proud of you!')
    expect(merged).toContain(gif)
    expect(extractCommentGifUrls(merged)).toEqual([gif])
    expect(stripCommentGifUrls(merged)).toBe('So proud of you!')
  })

  it('keeps spaces in a live comment draft so the spacebar can finish a sentence', () => {
    expect(stripCommentGifUrls('Very ')).toBe('Very')
    expect(commentDraftVisibleText('Very ')).toBe('Very ')
    expect(commentDraftVisibleText('Very good ')).toBe('Very good ')
    expect(commentDraftVisibleText('Very  good')).toBe('Very  good')

    const gif = 'https://i.giphy.com/l0MYt5jPR6QX5pnqM.gif'
    const draft = composeCommentDraft('Very good ', [gif])
    expect(commentDraftVisibleText(draft)).toBe('Very good ')
    expect(extractCommentGifUrls(draft)).toEqual([gif])
  })
})
