import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { fetchCatalogProducts } from './catalog-providers.ts'
import type { CatalogConnectionRow } from './catalog-sync.ts'
import { emptyCounts, upsertCatalogProduct } from './catalog-upsert.ts'

export async function runCatalogSync(
  admin: SupabaseClient,
  connection: CatalogConnectionRow,
  options: {
    trigger: 'manual' | 'connect' | 'webhook' | 'cron'
    mode: 'full' | 'inventory'
    runId?: string
  },
) {
  const runId =
    options.runId ??
    (
      await admin
        .from('shop_catalog_sync_runs')
        .insert({
          connection_id: connection.id,
          shop_id: connection.shop_id,
          provider: connection.provider,
          trigger: options.trigger,
          mode: options.mode,
          status: 'queued',
        })
        .select('id')
        .single()
    ).data?.id

  if (!runId) throw new Error('Could not create sync run')

  await admin
    .from('shop_catalog_sync_runs')
    .update({ status: 'running', started_at: new Date().toISOString() })
    .eq('id', runId)

  const counts = emptyCounts()
  const errors: string[] = []

  try {
    const products = await fetchCatalogProducts(connection)

    for (const product of products) {
      counts.seen += 1
      try {
        const result = await upsertCatalogProduct(admin, connection, product, options.mode)
        if (result === 'created') counts.created += 1
        else if (result === 'updated') counts.updated += 1
        else counts.skipped += 1
      } catch (error) {
        counts.errors += 1
        if (errors.length < 8) {
          errors.push(
            `${product.externalProductId}: ${error instanceof Error ? error.message : 'failed'}`,
          )
        }
      }
    }

    await admin
      .from('shop_catalog_sync_runs')
      .update({
        status: counts.errors && !counts.created && !counts.updated ? 'failed' : 'succeeded',
        products_seen: counts.seen,
        created_count: counts.created,
        updated_count: counts.updated,
        skipped_count: counts.skipped,
        error_count: counts.errors,
        error_summary: errors.length ? errors.join('\n') : null,
        finished_at: new Date().toISOString(),
      })
      .eq('id', runId)

    await admin
      .from('shop_catalog_connections')
      .update({
        last_synced_at: new Date().toISOString(),
        last_error: errors.length ? errors[0] : null,
        status: connection.status === 'paused' ? 'paused' : 'active',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)

    return { runId, counts, errors }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Sync failed'
    await admin
      .from('shop_catalog_sync_runs')
      .update({
        status: 'failed',
        products_seen: counts.seen,
        created_count: counts.created,
        updated_count: counts.updated,
        skipped_count: counts.skipped,
        error_count: counts.errors + 1,
        error_summary: message,
        finished_at: new Date().toISOString(),
      })
      .eq('id', runId)

    await admin
      .from('shop_catalog_connections')
      .update({
        last_error: message,
        status: 'error',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connection.id)

    throw error
  }
}
