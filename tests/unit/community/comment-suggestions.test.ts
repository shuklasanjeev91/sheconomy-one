import { describe, expect, it } from 'vitest'

import {
  commentSuggestionContextKey,
  filterCommentSuggestionChips,
  localCommentSuggestions,
  shortContentPhrase,
} from '~/community/lib/comment-suggestions'

describe('comment suggestions', () => {
  it('builds a stable key for equivalent post context objects', () => {
    const first = commentSuggestionContextKey({
      postType: 'product',
      content: 'A handmade bag',
      authorName: 'Asha Sharma',
      productTitle: 'Canvas Tote',
      hasMedia: true,
    })
    const second = commentSuggestionContextKey({
      postType: 'product',
      content: 'A handmade bag',
      authorName: 'Asha Sharma',
      productTitle: 'Canvas Tote',
      hasMedia: true,
    })

    expect(first).toBe(second)
  })

  it('changes the key when switching from post comment to reply context', () => {
    const postKey = commentSuggestionContextKey({
      postType: 'text',
      content: 'Launch update',
      authorName: 'Asha',
    })
    const replyKey = commentSuggestionContextKey({
      postType: 'text',
      content: 'Launch update',
      postAuthorName: 'Asha',
      authorName: 'Maya',
      parentComment: 'Congrats on the launch!',
    })

    expect(postKey).not.toBe(replyKey)
  })

  it('changes the key when existing comments change', () => {
    const bare = commentSuggestionContextKey({
      postType: 'post',
      content: 'Homemade almond chocolate rocks',
      authorName: 'Harbeen',
    })
    const threaded = commentSuggestionContextKey({
      postType: 'post',
      content: 'Homemade almond chocolate rocks',
      authorName: 'Harbeen',
      existingComments: [{ authorName: 'Maya', content: 'The packaging looks thoughtful' }],
    })

    expect(bare).not.toBe(threaded)
  })

  it('keeps local suggestions available without AI', () => {
    expect(
      localCommentSuggestions({
        postType: 'event',
        eventTitle: 'Founder Circle',
      }),
    ).toEqual(expect.arrayContaining(['Thanks for sharing the details. Looking forward to it!']))
  })

  it('uses LinkedIn-style reply starters when parentComment is set', () => {
    const rows = localCommentSuggestions({
      postType: 'text',
      content: 'We just shipped our new collection.',
      authorName: 'Maya Kapoor',
      postAuthorName: 'Asha',
      parentComment: 'Love the packaging details — how did you choose the materials?',
    })

    expect(rows.some((row) => /love this point/i.test(row))).toBe(true)
    expect(rows.some((row) => /great question/i.test(row))).toBe(true)
    expect(rows.some((row) => /so true about love this/i.test(row))).toBe(false)
    expect(rows.some((row) => /thanks for sharing this/i.test(row))).toBe(false)
    expect(rows[0]).toMatch(/Maya/)
    expect(rows.every((row) => row.length <= 140)).toBe(true)
  })

  it('grounds generic post chips in the post excerpt', () => {
    const rows = localCommentSuggestions({
      postType: 'post',
      content: 'Homemade is Mom Made. My mum’s almond chocolate rocks.',
      authorName: 'Dr Harbeen Arora Rai',
    })

    const joined = rows.join(' ').toLowerCase()
    expect(joined).toMatch(/homemade|mom made|almond|chocolate/)
    expect(rows.some((row) => /love this, dr/i.test(row))).toBe(true)
    expect(rows.some((row) => /appreciate you putting this out there/i.test(row))).toBe(false)
  })

  it('extracts a short phrase for grounded chips', () => {
    expect(shortContentPhrase('Homemade is Mom Made. More detail later.', 4)).toBe(
      'Homemade is Mom Made',
    )
  })

  it('refreshes local chips to stay related without concatenating the draft', () => {
    const rows = localCommentSuggestions({
      postType: 'text',
      content: 'We just shipped our new packaging line.',
      authorName: 'Asha',
      draftText: 'Love the packaging',
    })

    expect(rows.some((row) => /packaging/i.test(row))).toBe(true)
    expect(rows.every((row) => !/^love the packaging/i.test(row))).toBe(true)
    expect(commentSuggestionContextKey({ draftText: 'Love the packaging' })).not.toBe(
      commentSuggestionContextKey({ draftText: '' }),
    )
  })

  it('filters chips that merely echo or concatenate the draft', () => {
    expect(
      filterCommentSuggestionChips(
        [
          'Love the packaging',
          'Love the packaging — this really resonates.',
          'Really appreciate this take on packaging.',
        ],
        'Love the packaging',
      ),
    ).toEqual(['Really appreciate this take on packaging.'])
  })

  it('offers complete congratulations messages when typing wishes', () => {
    const rows = localCommentSuggestions({
      postType: 'celebration',
      celebrationTitle: 'New role at Ampersand',
      authorName: 'Maya',
      draftText: 'congrats',
    })

    expect(rows.some((row) => /congratulat/i.test(row))).toBe(true)
    expect(rows.every((row) => !/^congrats\b/i.test(row))).toBe(true)
  })
})
