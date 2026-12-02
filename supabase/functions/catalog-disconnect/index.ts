import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import {
  assertShopOwner,
  authenticatedUser,
  catalogCorsHeaders,
  json,
  loadConnection,
  publicConnectionView,
  serviceClient,
} from '../_shared/catalog-sync.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: catalogCorsHeaders })
  const user = await authenticatedUser(req)
  if (!user) return json({ error: 'Unauthorized' }, 401)

  try {
    const body = await req.json().catch(() => ({}))
    const connectionId = typeof body.connectionId === 'string' ? body.connectionId : ''
    const action =
      body.action === 'pause' || body.action === 'resume' || body.action === 'disconnect'
        ? body.action
        : 'disconnect'
    const unlinkListings = body.unlinkListings === true
    if (!connectionId) return json({ error: 'connectionId is required' }, 400)

    const admin = serviceClient()
    const connection = await loadConnection(admin, connectionId)
    if (!connection) return json({ error: 'Connection not found' }, 404)
    if (!(await assertShopOwner(admin, connection.shop_id, user.id))) {
      return json({ error: 'You do not own this shop' }, 403)
    }

    if (action === 'pause') {
      const { data, error } = await admin
        .from('shop_catalog_connections')
        .update({ status: 'paused', updated_at: new Date().toISOString() })
        .eq('id', connectionId)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return json({ connection: data ? publicConnectionView(data) : null })
    }

    if (action === 'resume') {
      const { data, error } = await admin
        .from('shop_catalog_connections')
        .update({ status: 'active', last_error: null, updated_at: new Date().toISOString() })
        .eq('id', connectionId)
        .select('*')
        .single()
      if (error) throw new Error(error.message)
      return json({ connection: data ? publicConnectionView(data) : null })
    }

    if (unlinkListings) {
      await admin.from('shop_catalog_external_items').delete().eq('connection_id', connectionId)
    }

    const { data: updated, error } = await admin
      .from('shop_catalog_connections')
      .update({
        status: 'disconnected',
        access_token_ciphertext: null,
        access_token_iv: null,
        access_token_tag: null,
        consumer_key_ciphertext: null,
        consumer_key_iv: null,
        consumer_key_tag: null,
        consumer_secret_ciphertext: null,
        consumer_secret_iv: null,
        consumer_secret_tag: null,
        webhook_secret: null,
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', connectionId)
      .select('*')
      .single()

    if (error) throw new Error(error.message)
    return json({ connection: updated ? publicConnectionView(updated) : null })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Disconnect failed'
    return json({ error: message }, 500)
  }
})
