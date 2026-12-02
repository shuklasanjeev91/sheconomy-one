import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { encryptCatalogSecret, randomBase64Url, sha256Base64Url } from '../_shared/catalog-crypto.ts'
import { registerShopifyWebhooks } from '../_shared/catalog-providers.ts'
import { runCatalogSync } from '../_shared/catalog-run.ts'
import {
  normalizeShopifyDomain,
  serviceClient,
  shopifyAppCredentials,
  shopifyOauthCallbackUrl,
  SHOPIFY_SCOPES,
} from '../_shared/catalog-sync.ts'

function htmlRedirect(url: string) {
  return new Response(
    `<!doctype html><html><head><meta http-equiv="refresh" content="0;url=${url}" /><script>location.replace(${JSON.stringify(url)})</script></head><body>Connecting Shopify…</body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

function appRedirect(path: string, params: Record<string, string>) {
  const webBase = Deno.env.get('EXPO_PUBLIC_WEB_APP_URL') || Deno.env.get('PUBLIC_WEB_APP_URL') || ''
  const query = new URLSearchParams(params)
  if (webBase) {
    return `${webBase.replace(/\/$/, '')}${path}?${query.toString()}`
  }
  return `${path}?${query.toString()}`
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url)
    const code = url.searchParams.get('code') || ''
    const state = url.searchParams.get('state') || ''
    const shopParam = url.searchParams.get('shop') || ''
    if (!code || !state) {
      return htmlRedirect(appRedirect('/vendor/catalog-sync', { catalog_sync: 'error', message: 'missing_oauth_params' }))
    }

    const admin = serviceClient()
    const stateHash = await sha256Base64Url(state)
    const { data: oauthState } = await admin
      .from('shop_catalog_oauth_states')
      .select('*')
      .eq('state_hash', stateHash)
      .is('consumed_at', null)
      .maybeSingle()

    if (!oauthState || new Date(oauthState.expires_at).getTime() < Date.now()) {
      return htmlRedirect(appRedirect('/vendor/catalog-sync', { catalog_sync: 'error', message: 'oauth_state_expired' }))
    }

    const storeDomain =
      normalizeShopifyDomain(shopParam) || normalizeShopifyDomain(oauthState.store_domain)
    if (!storeDomain) {
      return htmlRedirect(appRedirect('/vendor/catalog-sync', { catalog_sync: 'error', message: 'invalid_shop' }))
    }

    const { apiKey, apiSecret } = shopifyAppCredentials()
    const tokenResponse = await fetch(`https://${storeDomain}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: apiKey,
        client_secret: apiSecret,
        code,
      }),
    })
    const tokenPayload = await tokenResponse.json()
    if (!tokenResponse.ok || !tokenPayload.access_token) {
      throw new Error(tokenPayload.error_description || tokenPayload.error || 'Token exchange failed')
    }

    const encrypted = await encryptCatalogSecret(tokenPayload.access_token)
    const webhookSecret = randomBase64Url(24)
    const scopes =
      typeof tokenPayload.scope === 'string'
        ? tokenPayload.scope.split(',').map((s: string) => s.trim()).filter(Boolean)
        : [...SHOPIFY_SCOPES]

    const { data: connection, error } = await admin
      .from('shop_catalog_connections')
      .upsert(
        {
          shop_id: oauthState.shop_id,
          provider: 'shopify',
          status: 'active',
          store_domain: storeDomain,
          store_base_url: `https://${storeDomain}`,
          access_token_ciphertext: encrypted.ciphertext,
          access_token_iv: encrypted.iv,
          access_token_tag: encrypted.tag,
          scopes,
          webhook_secret: webhookSecret,
          sync_inventory: true,
          sync_catalog: true,
          created_by: oauthState.user_id,
          last_error: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'shop_id,provider' },
      )
      .select('*')
      .single()

    if (error || !connection) throw new Error(error?.message || 'Could not save connection')

    await admin
      .from('shop_catalog_oauth_states')
      .update({ consumed_at: new Date().toISOString() })
      .eq('id', oauthState.id)

    const webhookUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/catalog-webhook-shopify`
    await registerShopifyWebhooks(connection, webhookUrl)

    // Kick off first full sync (best-effort; UI can also Sync now).
    try {
      await runCatalogSync(admin, connection, { trigger: 'connect', mode: 'full' })
    } catch {
      // Connection still saved; seller can retry sync.
    }

    const redirectTo =
      typeof oauthState.redirect_to === 'string' && oauthState.redirect_to.startsWith('/')
        ? oauthState.redirect_to
        : '/vendor/catalog-sync'

    return htmlRedirect(
      appRedirect(redirectTo, { catalog_sync: 'connected', provider: 'shopify' }),
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : 'oauth_failed'
    return htmlRedirect(
      appRedirect('/vendor/catalog-sync', {
        catalog_sync: 'error',
        message: message.slice(0, 120),
      }),
    )
  }
})
