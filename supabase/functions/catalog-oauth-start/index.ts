import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { randomBase64Url, sha256Base64Url } from '../_shared/catalog-crypto.ts'
import {
  assertShopOwner,
  authenticatedUser,
  catalogCorsHeaders,
  json,
  normalizeShopifyDomain,
  serviceClient,
  shopifyAppCredentials,
  shopifyOauthCallbackUrl,
  SHOPIFY_SCOPES,
} from '../_shared/catalog-sync.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: catalogCorsHeaders })
  const user = await authenticatedUser(req)
  if (!user) return json({ error: 'Unauthorized' }, 401)

  try {
    const body = await req.json().catch(() => ({}))
    const shopId = typeof body.shopId === 'string' ? body.shopId : ''
    const storeDomain = normalizeShopifyDomain(typeof body.storeDomain === 'string' ? body.storeDomain : '')
    if (!shopId) return json({ error: 'shopId is required' }, 400)
    if (!storeDomain) {
      return json({ error: 'Enter a valid Shopify domain (e.g. mystore.myshopify.com)' }, 400)
    }

    const admin = serviceClient()
    if (!(await assertShopOwner(admin, shopId, user.id))) {
      return json({ error: 'You do not own this shop' }, 403)
    }

    const { apiKey } = shopifyAppCredentials()
    const state = randomBase64Url(32)
    const redirectTo =
      typeof body.redirectTo === 'string' && body.redirectTo.startsWith('/')
        ? body.redirectTo
        : '/vendor/catalog-sync'

    const { error } = await admin.from('shop_catalog_oauth_states').insert({
      shop_id: shopId,
      user_id: user.id,
      provider: 'shopify',
      state_hash: await sha256Base64Url(state),
      store_domain: storeDomain,
      redirect_to: redirectTo,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    })
    if (error) throw new Error(error.message)

    const authorization = new URL(`https://${storeDomain}/admin/oauth/authorize`)
    authorization.searchParams.set('client_id', apiKey)
    authorization.searchParams.set('scope', SHOPIFY_SCOPES.join(','))
    authorization.searchParams.set('redirect_uri', shopifyOauthCallbackUrl())
    authorization.searchParams.set('state', state)

    return json({ authorizationUrl: authorization.toString(), configured: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start Shopify OAuth'
    const configured = !/not configured/i.test(message)
    return json({ error: message, configured }, configured ? 503 : 200)
  }
})
