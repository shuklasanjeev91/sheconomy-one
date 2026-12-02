import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { runCatalogSync } from '../_shared/catalog-run.ts'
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
    const mode = body.mode === 'inventory' ? 'inventory' : 'full'
    if (!connectionId) return json({ error: 'connectionId is required' }, 400)

    const admin = serviceClient()
    const connection = await loadConnection(admin, connectionId)
    if (!connection) return json({ error: 'Connection not found' }, 404)
    if (!(await assertShopOwner(admin, connection.shop_id, user.id))) {
      return json({ error: 'You do not own this shop' }, 403)
    }
    if (connection.status === 'disconnected') {
      return json({ error: 'Reconnect this store before syncing' }, 400)
    }
    if (connection.status === 'paused') {
      return json({ error: 'Resume sync before running a manual sync' }, 400)
    }

    const result = await runCatalogSync(admin, connection, {
      trigger: 'manual',
      mode,
    })

    const fresh = await loadConnection(admin, connectionId)
    return json({
      runId: result.runId,
      counts: result.counts,
      errors: result.errors,
      connection: fresh ? publicConnectionView(fresh) : null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sync failed'
    return json({ error: message }, 500)
  }
})
