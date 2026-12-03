import { describe, expect, it } from 'vitest'

import { isFounderProfileRole } from '~/lib/identity/founder-profile'
import { EMPTY_SHOP_FORM_DATA, type Shop } from '~/lib/shop/shop.type'
import { shopToFormData } from '~/lib/shop/shop.utils'

describe('founder profile identity', () => {
  it('treats vendor and admin roles as founder profiles', () => {
    expect(isFounderProfileRole('V')).toBe(true)
    expect(isFounderProfileRole('A')).toBe(true)
    expect(isFounderProfileRole('U')).toBe(false)
    expect(isFounderProfileRole(null)).toBe(false)
  })

  it('keeps empty shop form free of profile business_name and includes legal_business_name', () => {
    expect(EMPTY_SHOP_FORM_DATA).toMatchObject({
      shop_name: '',
      legal_business_name: '',
    })
    expect(EMPTY_SHOP_FORM_DATA).not.toHaveProperty('business_name')
  })

  it('maps shop legal_business_name into the edit form (not profile business_name)', () => {
    const shop = {
      id: 'shop-1',
      user_id: 'user-1',
      shop_name: 'Prabhat Art',
      legal_business_name: 'Priya Futane Arts LLP',
      shop_description: 'Handmade art',
      logo_url: null,
      website_url: null,
      shop_phone_number: null,
      shop_email: null,
      shop_address_id: null,
      shop_categories: ['Art'],
      shop_hours: {},
      social_links: {},
      shop_currency: 'INR',
      shop_metadata: {
        gst_compliance: {
          revenue_above_20l: false,
        },
      },
      is_active: true,
      verified: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      average_rating: null,
      total_reviews: null,
      tax_configuration: null,
      slug: 'prabhat-art',
    } as unknown as Shop

    const form = shopToFormData(shop)
    expect(form.shop_name).toBe('Prabhat Art')
    expect(form.legal_business_name).toBe('Priya Futane Arts LLP')
    expect(form).not.toHaveProperty('business_name')
  })
})
