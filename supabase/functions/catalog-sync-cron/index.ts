import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { runCatalogSync } from '../_shared/catalog-run.ts'
import {
  catalogCorsHeaders,
  json,
  serviceClient,
  verifyCronSecret,
  type CatalogConnectionRow,
} from '../_shared/catalog-sync.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: catalogCorsHeaders })
  if (!verifyCronSecret(req)) return json({ error: 'Unauthorized' }, 401)

  const admin = serviceClient()
  const { data: connections } = await admin
    .from('shop_catalog_connections')
    .select('*')
    .eq('status', 'active')
    .eq('sync_inventory', true)

  const rows = (connections as CatalogConnectionRow[] | null) ?? []
  const results: Array<{ id: string; provider: string; ok: boolean; error?: string }> = []

  for (const connection of rows) {
    const dueMs = (connection.interval_minutes || 15) * 60 * 1000
    const last = connection.last_synced_at ? new Date(connection.last_synced_at).getTime() : 0
    if (Date.now() - last < dueMs * 0.8) {
      results.push({ id: connection.id, provider: connection.provider, ok: true, error: 'skipped_recent' })
      continue
    }

    // Woo: inventory poll. Shopify: safety-net inventory poll (webhooks are primary).
    try {
      await runCatalogSync(admin, connection, {
        trigger: 'cron',
        mode: connection.provider === 'woocommerce' ? 'full' : 'inventory',
      })
      results.push({ id: connection.id, provider: connection.provider, ok: true })
    } catch (error) {
      results.push({
        id: connection.id,
        provider: connection.provider,
        ok: false,
        error: error instanceof Error ? error.message : 'failed',
      })
    }
  }

  return json({ processed: results.length, results })
})
