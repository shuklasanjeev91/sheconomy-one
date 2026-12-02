import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit'

import {
  connectCatalogProvider,
  connectShopifyStore,
  fetchCatalogConnections,
  fetchRecentCatalogSyncRuns,
  runCatalogSyncNow,
  setCatalogConnectionAction,
} from '~/lib/catalog-sync/catalog-sync.service'
import type {
  CatalogSyncConnection,
  CatalogSyncHubTab,
  CatalogSyncProvider,
  CatalogSyncRun,
} from '~/lib/catalog-sync/catalog-sync.type'
type CatalogSyncState = {
  shopId: string | null
  activeTab: CatalogSyncHubTab
  connections: CatalogSyncConnection[]
  runs: CatalogSyncRun[]
  isLoading: boolean
  isMutating: boolean
  error: string | null
}

const initialState: CatalogSyncState = {
  shopId: null,
  activeTab: 'spreadsheet',
  connections: [],
  runs: [],
  isLoading: false,
  isMutating: false,
  error: null,
}

export const loadCatalogSync = createAsyncThunk(
  'catalogSync/load',
  async (shopId: string) => {
    const [connections, runs] = await Promise.all([
      fetchCatalogConnections(shopId),
      fetchRecentCatalogSyncRuns(shopId),
    ])
    return { shopId, connections, runs }
  },
)

export const connectShopifyThunk = createAsyncThunk(
  'catalogSync/connectShopify',
  async (params: { shopId: string; storeDomain: string }) => {
    await connectShopifyStore(params)
  },
)

export const connectProviderThunk = createAsyncThunk(
  'catalogSync/connectProvider',
  async (params: Record<string, string> & { provider: CatalogSyncProvider; shopId: string }) => {
    const connection = await connectCatalogProvider(params)
    const runs = await fetchRecentCatalogSyncRuns(params.shopId)
    return { connection, runs }
  },
)

/** @deprecated Prefer connectProviderThunk */
export const connectWooThunk = connectProviderThunk

export const syncCatalogNowThunk = createAsyncThunk(
  'catalogSync/syncNow',
  async (params: { shopId: string; connectionId: string; mode?: 'full' | 'inventory' }) => {
    await runCatalogSyncNow({ connectionId: params.connectionId, mode: params.mode })
    const [connections, runs] = await Promise.all([
      fetchCatalogConnections(params.shopId),
      fetchRecentCatalogSyncRuns(params.shopId),
    ])
    return { connections, runs }
  },
)

export const catalogConnectionActionThunk = createAsyncThunk(
  'catalogSync/connectionAction',
  async (params: {
    shopId: string
    connectionId: string
    action: 'pause' | 'resume' | 'disconnect'
  }) => {
    await setCatalogConnectionAction({
      connectionId: params.connectionId,
      action: params.action,
    })
    const connections = await fetchCatalogConnections(params.shopId)
    return { connections }
  },
)

const catalogSyncSlice = createSlice({
  name: 'catalogSync',
  initialState,
  reducers: {
    setCatalogSyncTab(state, action: PayloadAction<CatalogSyncHubTab>) {
      state.activeTab = action.payload
    },
    resetCatalogSync() {
      return initialState
    },
    clearCatalogSyncError(state) {
      state.error = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadCatalogSync.pending, (state) => {
        state.isLoading = true
        state.error = null
      })
      .addCase(loadCatalogSync.fulfilled, (state, action) => {
        state.isLoading = false
        state.shopId = action.payload.shopId
        state.connections = action.payload.connections
        state.runs = action.payload.runs
      })
      .addCase(loadCatalogSync.rejected, (state, action) => {
        state.isLoading = false
        state.error = action.error.message || 'Could not load catalog sync'
      })
      .addCase(connectShopifyThunk.pending, (state) => {
        state.isMutating = true
        state.error = null
      })
      .addCase(connectShopifyThunk.fulfilled, (state) => {
        state.isMutating = false
      })
      .addCase(connectShopifyThunk.rejected, (state, action) => {
        state.isMutating = false
        state.error = action.error.message || 'Shopify connect failed'
      })
      .addCase(connectProviderThunk.pending, (state) => {
        state.isMutating = true
        state.error = null
      })
      .addCase(connectProviderThunk.fulfilled, (state, action) => {
        state.isMutating = false
        const next = state.connections.filter((c) => c.provider !== action.payload.connection.provider)
        next.push(action.payload.connection)
        state.connections = next
        state.runs = action.payload.runs
      })
      .addCase(connectProviderThunk.rejected, (state, action) => {
        state.isMutating = false
        state.error = action.error.message || 'Store connect failed'
      })
      .addCase(syncCatalogNowThunk.pending, (state) => {
        state.isMutating = true
        state.error = null
      })
      .addCase(syncCatalogNowThunk.fulfilled, (state, action) => {
        state.isMutating = false
        state.connections = action.payload.connections
        state.runs = action.payload.runs
      })
      .addCase(syncCatalogNowThunk.rejected, (state, action) => {
        state.isMutating = false
        state.error = action.error.message || 'Sync failed'
      })
      .addCase(catalogConnectionActionThunk.pending, (state) => {
        state.isMutating = true
        state.error = null
      })
      .addCase(catalogConnectionActionThunk.fulfilled, (state, action) => {
        state.isMutating = false
        state.connections = action.payload.connections
      })
      .addCase(catalogConnectionActionThunk.rejected, (state, action) => {
        state.isMutating = false
        state.error = action.error.message || 'Could not update connection'
      })
  },
})

export const { setCatalogSyncTab, resetCatalogSync, clearCatalogSyncError } = catalogSyncSlice.actions
export const catalogSyncReducer = catalogSyncSlice.reducer

export function selectCatalogSync(state: { catalogSync: CatalogSyncState }) {
  return state.catalogSync
}

export function selectConnectionForProvider(
  state: { catalogSync: CatalogSyncState },
  provider: CatalogSyncConnection['provider'],
) {
  return state.catalogSync.connections.find((row) => row.provider === provider) ?? null
}
