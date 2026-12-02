import { openExternalUrl } from '~/lib/platform/openUrl'
import { supabase } from '~/lib/supabase/client'
import { readSupabaseFunctionError } from '~/lib/supabase/function-error'
import type {
  CatalogSyncConnection,
  CatalogSyncProvider,
  CatalogSyncRun,
} from '~/lib/catalog-sync/catalog-sync.type'

export type { CatalogSyncProvider }

const CONNECTION_SELECT =
  'id, shop_id, provider, status, store_domain, store_base_url, sync_inventory, sync_catalog, interval_minutes, last_synced_at, last_error'

function mapConnection(row: Record<string, unknown>): CatalogSyncConnection {
  return {
    id: String(row.id),
    shop_id: String(row.shop_id),
    provider: row.provider as CatalogSyncProvider,
    status: row.status as CatalogSyncConnection['status'],
    store_domain: (row.store_domain as string | null) ?? null,
    store_base_url: (row.store_base_url as string | null) ?? null,
    sync_inventory: Boolean(row.sync_inventory),
    sync_catalog: Boolean(row.sync_catalog),
    interval_minutes: Number(row.interval_minutes ?? 15),
    last_synced_at: (row.last_synced_at as string | null) ?? null,
    last_error: (row.last_error as string | null) ?? null,
  }
}

export async function fetchCatalogConnections(shopId: string): Promise<CatalogSyncConnection[]> {
  const { data, error } = await supabase
    .from('shop_catalog_connections' as never)
    .select(CONNECTION_SELECT)
    .eq('shop_id' as never, shopId as never)
    .neq('status' as never, 'disconnected' as never)
    .order('provider' as never, { ascending: true })

  if (error) throw new Error(error.message)
  return ((data as unknown as Record<string, unknown>[]) ?? []).map(mapConnection)
}

export async function fetchRecentCatalogSyncRuns(
  shopId: string,
  limit = 8,
): Promise<CatalogSyncRun[]> {
  const { data, error } = await supabase
    .from('shop_catalog_sync_runs' as never)
    .select(
      'id, connection_id, shop_id, provider, trigger, mode, status, products_seen, created_count, updated_count, skipped_count, error_count, error_summary, started_at, finished_at, created_at',
    )
    .eq('shop_id' as never, shopId as never)
    .order('created_at' as never, { ascending: false })
    .limit(limit)

  if (error) throw new Error(error.message)
  return ((data as unknown as CatalogSyncRun[]) ?? [])
}

export async function startShopifyCatalogOAuth(params: {
  shopId: string
  storeDomain: string
  redirectTo?: string
}): Promise<{ authorizationUrl: string }> {
  const { data, error } = await supabase.functions.invoke('catalog-oauth-start', {
    body: {
      shopId: params.shopId,
      storeDomain: params.storeDomain,
      redirectTo: params.redirectTo ?? '/vendor/catalog-sync',
    },
  })
  const payload = (data ?? {}) as {
    authorizationUrl?: string
    error?: string
    configured?: boolean
  }
  if (error || payload.error || !payload.authorizationUrl) {
    const detail = await readSupabaseFunctionError(error, payload, 'Could not start Shopify connect')
    if (/not configured/i.test(detail) || payload.configured === false) {
      throw new Error(
        'Shopify sync is not configured yet. Ask an admin to set SHOPIFY_API_KEY / SHOPIFY_API_SECRET on Supabase.',
      )
    }
    throw new Error(detail)
  }
  return { authorizationUrl: payload.authorizationUrl }
}

export async function connectShopifyStore(params: {
  shopId: string
  storeDomain: string
  redirectTo?: string
}): Promise<void> {
  const { authorizationUrl } = await startShopifyCatalogOAuth(params)
  const opened = await openExternalUrl(authorizationUrl)
  if (!opened) throw new Error('Could not open the Shopify authorization page')
}

export async function connectWooCommerceStore(params: {
  shopId: string
  storeUrl: string
  consumerKey: string
  consumerSecret: string
}): Promise<CatalogSyncConnection> {
  return connectCatalogProvider({
    provider: 'woocommerce',
    shopId: params.shopId,
    storeUrl: params.storeUrl,
    consumerKey: params.consumerKey,
    consumerSecret: params.consumerSecret,
  })
}

/** Connect any non-Shopify catalog provider via catalog-connect edge function. */
export async function connectCatalogProvider(
  body: Record<string, string> & { provider: CatalogSyncProvider; shopId: string },
): Promise<CatalogSyncConnection> {
  const { data, error } = await supabase.functions.invoke('catalog-connect', { body })
  const payload = (data ?? {}) as {
    connection?: CatalogSyncConnection
    error?: string
    syncError?: string | null
  }
  if (error || payload.error || !payload.connection) {
    throw new Error(
      await readSupabaseFunctionError(error, payload, `Could not connect ${body.provider}`),
    )
  }
  return payload.connection
}

export async function runCatalogSyncNow(params: {
  connectionId: string
  mode?: 'full' | 'inventory'
}): Promise<{ runId: string; connection: CatalogSyncConnection | null }> {
  const { data, error } = await supabase.functions.invoke('catalog-sync-run', {
    body: {
      connectionId: params.connectionId,
      mode: params.mode ?? 'full',
    },
  })
  const payload = (data ?? {}) as {
    runId?: string
    connection?: CatalogSyncConnection | null
    error?: string
  }
  if (error || payload.error || !payload.runId) {
    throw new Error(await readSupabaseFunctionError(error, payload, 'Sync failed'))
  }
  return { runId: payload.runId, connection: payload.connection ?? null }
}

export async function setCatalogConnectionAction(params: {
  connectionId: string
  action: 'pause' | 'resume' | 'disconnect'
  unlinkListings?: boolean
}): Promise<CatalogSyncConnection | null> {
  const { data, error } = await supabase.functions.invoke('catalog-disconnect', {
    body: params,
  })
  const payload = (data ?? {}) as {
    connection?: CatalogSyncConnection | null
    error?: string
  }
  if (error || payload.error) {
    throw new Error(await readSupabaseFunctionError(error, payload, 'Could not update connection'))
  }
  return payload.connection ?? null
}
