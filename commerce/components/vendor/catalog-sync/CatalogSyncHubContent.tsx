import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { Button, Field, Icons, Input, Spinner, Text, XStack, YStack, useAppToast } from '~/components/ui'
import { BulkImportContent } from '~/commerce/components/vendor/bulk-import/BulkImportContent'
import { CatalogSyncConnectionCard } from '~/commerce/components/vendor/catalog-sync/CatalogSyncConnectionCard'
import { CatalogSyncInstructions } from '~/commerce/components/vendor/catalog-sync/CatalogSyncInstructions'
import {
  catalogConnectionActionThunk,
  clearCatalogSyncError,
  connectProviderThunk,
  connectShopifyThunk,
  loadCatalogSync,
  selectCatalogSync,
  setCatalogSyncTab,
  syncCatalogNowThunk,
} from '~/lib/catalog-sync/catalog-sync.store'
import {
  CATALOG_SYNC_PROVIDER_META,
  type CatalogSyncHubTab,
} from '~/lib/catalog-sync/catalog-sync.type'
import { useAppDispatch, useAppSelector } from '~/lib/store/hooks'
import type { AppUiTokens } from '~/lib/theme/app-ui'

type CatalogSyncHubContentProps = {
  ui: AppUiTokens
  shopId: string
  isDesktop: boolean
  onImportComplete?: () => void
}

const TABS: Array<{ id: CatalogSyncHubTab; label: string }> = [
  { id: 'spreadsheet', label: 'Spreadsheet' },
  { id: 'shopify', label: 'Shopify' },
  { id: 'woocommerce', label: 'WooCommerce' },
  { id: 'magento', label: 'Magento' },
  { id: 'amazon', label: 'Amazon' },
  { id: 'flipkart', label: 'Flipkart' },
  { id: 'bigcommerce', label: 'BigCommerce' },
  { id: 'etsy', label: 'Etsy' },
  { id: 'custom_api', label: 'Other CMS' },
]

type FormState = Record<string, string>

const EMPTY_FORM: FormState = {}

export function CatalogSyncHubContent({
  ui,
  shopId,
  isDesktop,
  onImportComplete,
}: CatalogSyncHubContentProps) {
  const dispatch = useAppDispatch()
  const toast = useAppToast()
  const { activeTab, connections, runs, isLoading, isMutating, error } =
    useAppSelector(selectCatalogSync)

  const [shopifyDomain, setShopifyDomain] = useState('')
  const [form, setForm] = useState<FormState>(EMPTY_FORM)

  useEffect(() => {
    void dispatch(loadCatalogSync(shopId))
  }, [dispatch, shopId])

  useEffect(() => {
    setForm(EMPTY_FORM)
  }, [activeTab])

  useEffect(() => {
    if (!error) return
    toast.show('Catalog sync', { tone: 'danger', message: error })
    dispatch(clearCatalogSyncError())
  }, [dispatch, error, toast])

  const connectionForTab = useMemo(() => {
    if (activeTab === 'spreadsheet') return null
    return connections.find((row) => row.provider === activeTab) ?? null
  }, [activeTab, connections])

  const latestFor = (connectionId: string | undefined) =>
    connectionId ? runs.find((run) => run.connection_id === connectionId) ?? null : null

  function setField(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function handleConnected(providerLabel: string) {
    toast.show(`${providerLabel} connected`, {
      tone: 'success',
      message: 'Initial catalog sync finished. Use Sync now anytime.',
    })
    setForm(EMPTY_FORM)
    onImportComplete?.()
  }

  if (Platform.OS !== 'web') {
    return (
      <YStack padding="$4" gap="$3" alignItems="center">
        <Icons.Upload size={32} color={ui.textMuted} />
        <Text fontSize={14} color={ui.textSecondary} textAlign="center">
          Catalog migrate and sync is available on web. Open the vendor console in your browser to
          connect Shopify, WooCommerce, Magento, Amazon, Flipkart, and other stores.
        </Text>
      </YStack>
    )
  }

  return (
    <YStack gap="$4">
      <YStack gap="$2">
        <Text fontSize={14} color={ui.textSecondary} lineHeight={20}>
          Connect your existing website or marketplace, enter the details below, and sync products
          plus inventory into SHEconomy. Sync is inbound only — we do not push edits back to the
          source.
        </Text>
        <XStack gap="$2" flexWrap="wrap">
          {TABS.map((tab) => {
            const active = activeTab === tab.id
            return (
              <Button
                key={tab.id}
                size="$2"
                tone={active ? 'primary' : 'outline'}
                borderRadius={999}
                onPress={() => dispatch(setCatalogSyncTab(tab.id))}
              >
                {tab.label}
              </Button>
            )
          })}
        </XStack>
      </YStack>

      {isLoading ? (
        <XStack alignItems="center" gap="$2">
          <Spinner size="small" color={ui.brand} />
          <Text fontSize={13} color={ui.textSecondary}>
            Loading connections…
          </Text>
        </XStack>
      ) : null}

      {activeTab === 'spreadsheet' ? (
        <YStack gap="$3">
          <CatalogSyncInstructions
            ui={ui}
            title="How to import from a spreadsheet"
            steps={[
              'Download the CSV or Excel template.',
              'Fill one row per product (title, price, stock, HTTPS image URLs).',
              'Upload the file, fix any validation errors, then start import.',
              'Imported rows become listings on your SHEconomy shop.',
            ]}
            notes={[
              'Best for one-time migrate from Amazon/Flipkart exports or any CMS.',
              'Image columns must be public HTTPS links.',
            ]}
          />
          <BulkImportContent
            ui={ui}
            shopId={shopId}
            isDesktop={isDesktop}
            onImportComplete={onImportComplete}
          />
        </YStack>
      ) : null}

      {activeTab === 'shopify' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from Shopify"
          steps={[
            'Enter your Shopify domain (mystore.myshopify.com).',
            'Tap Connect Shopify and approve read access.',
            'We import the catalog automatically after approval.',
            'Use Sync now anytime; stock also updates via webhooks.',
          ]}
          notes={[
            'Scopes: read_products, read_inventory.',
            'Requires SHOPIFY_API_KEY / SHOPIFY_API_SECRET on the server.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <Field label="Shopify store domain">
            <Input
              value={shopifyDomain}
              onChangeText={setShopifyDomain}
              placeholder="mystore.myshopify.com"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Field>
          <Button
            tone="primary"
            size="$3"
            borderRadius={999}
            disabled={isMutating || !shopifyDomain.trim()}
            icon={isMutating ? <Spinner size="small" /> : <Icons.Link size={16} />}
            onPress={() => {
              void dispatch(
                connectShopifyThunk({ shopId, storeDomain: shopifyDomain.trim() }),
              ).then((result) => {
                if (connectShopifyThunk.fulfilled.match(result)) {
                  toast.show('Continue in Shopify', {
                    tone: 'success',
                    message: 'Approve access, then you will return here.',
                  })
                }
              })
            }}
          >
            Connect Shopify
          </Button>
        </ProviderPanel>
      ) : null}

      {activeTab === 'woocommerce' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from WooCommerce"
          steps={[
            'WooCommerce → Settings → Advanced → REST API → Add key (Read).',
            'Copy Consumer key and Consumer secret.',
            'Paste store URL + keys below and connect.',
            'We import now and refresh about every 15 minutes.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'storeUrl', label: 'Store URL', placeholder: 'https://yourstore.com' },
              { key: 'consumerKey', label: 'Consumer key', placeholder: 'ck_...' },
              { key: 'consumerSecret', label: 'Consumer secret', placeholder: 'cs_...', secure: true },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.storeUrl || !form.consumerKey || !form.consumerSecret}
            label="Connect WooCommerce"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'woocommerce',
                  shopId,
                  storeUrl: form.storeUrl,
                  consumerKey: form.consumerKey,
                  consumerSecret: form.consumerSecret,
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('WooCommerce')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'magento' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from Magento 2"
          steps={[
            'In Magento Admin create an Integration (or Admin token) with Catalog read access.',
            'Copy the Access Token.',
            'Enter your Magento base URL, optional store code (default), and the token.',
            'Connect — we pull products via Magento REST (/rest/{store}/V1/products).',
          ]}
          notes={['Works with Magento 2 Open Source / Adobe Commerce.', 'Use HTTPS storefront URL.']}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'storeUrl', label: 'Magento base URL', placeholder: 'https://shop.example.com' },
              { key: 'storeCode', label: 'Store code (optional)', placeholder: 'default' },
              { key: 'accessToken', label: 'Access token', placeholder: '••••••••', secure: true },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.storeUrl || !form.accessToken}
            label="Connect Magento"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'magento',
                  shopId,
                  storeUrl: form.storeUrl,
                  storeCode: form.storeCode || 'default',
                  accessToken: form.accessToken,
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('Magento')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'amazon' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from Amazon Seller Central"
          steps={[
            'Create an SP-API app in Seller Central / Developer Central and authorize your seller account.',
            'Copy LWA Client ID, Client Secret, and Refresh Token.',
            'Enter your Seller ID (Merchant Token) and Marketplace ID (India default A21TJRUUN4KGV).',
            'Connect — we import Listings Items (title, price, images, fulfillment qty).',
          ]}
          notes={[
            'Region: use eu for IN/EU marketplaces, na for North America, fe for Far East.',
            'Your SP-API app must allow Listings access.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'clientId', label: 'LWA Client ID', placeholder: 'amzn1.application-oa2-client...' },
              { key: 'clientSecret', label: 'LWA Client Secret', placeholder: '••••••••', secure: true },
              { key: 'refreshToken', label: 'Refresh token', placeholder: 'Atzr|...', secure: true },
              { key: 'sellerId', label: 'Seller ID', placeholder: 'A1XXXX' },
              { key: 'marketplaceId', label: 'Marketplace ID', placeholder: 'A21TJRUUN4KGV' },
              { key: 'region', label: 'API region', placeholder: 'eu' },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.clientId || !form.clientSecret || !form.refreshToken || !form.sellerId}
            label="Connect Amazon"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'amazon',
                  shopId,
                  clientId: form.clientId,
                  clientSecret: form.clientSecret,
                  refreshToken: form.refreshToken,
                  sellerId: form.sellerId,
                  marketplaceId: form.marketplaceId || 'A21TJRUUN4KGV',
                  region: form.region || 'eu',
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('Amazon')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'flipkart' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from Flipkart Seller Hub"
          steps={[
            'In Flipkart Seller Hub / Partner portal create API access and generate an access token.',
            'Paste the access token (and optional Seller ID) below.',
            'Connect — we pull seller listings (title, price, inventory, images when available).',
            'Use Sync now for a fresh pull; cron also refreshes about every 15 minutes.',
          ]}
          notes={['Token scopes must allow listings read.', 'If the API rejects the token, regenerate it in Seller Hub.']}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'accessToken', label: 'Access token', placeholder: '••••••••', secure: true },
              { key: 'sellerId', label: 'Seller ID (optional)', placeholder: 'SLR...' },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.accessToken}
            label="Connect Flipkart"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'flipkart',
                  shopId,
                  accessToken: form.accessToken,
                  sellerId: form.sellerId || '',
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('Flipkart')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'bigcommerce' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from BigCommerce"
          steps={[
            'In BigCommerce create an API account with Products read-only.',
            'Copy the Store Hash and Access Token.',
            'Paste them below and connect.',
            'We import catalog products with images and variants.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'storeHash', label: 'Store hash', placeholder: 'abcd1234' },
              { key: 'accessToken', label: 'Access token', placeholder: '••••••••', secure: true },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.storeHash || !form.accessToken}
            label="Connect BigCommerce"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'bigcommerce',
                  shopId,
                  storeHash: form.storeHash,
                  accessToken: form.accessToken,
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('BigCommerce')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'etsy' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from Etsy"
          steps={[
            'Create an Etsy app and obtain an API key plus OAuth access token with listings_r.',
            'Find your numeric Etsy Shop ID.',
            'Paste API key, access token, and shop ID below.',
            'Connect — we import active listings with images and inventory.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'apiKey', label: 'API key (x-api-key)', placeholder: 'etsy-app-key' },
              { key: 'accessToken', label: 'OAuth access token', placeholder: '••••••••', secure: true },
              { key: 'shopId', label: 'Shop ID', placeholder: '12345678' },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.apiKey || !form.accessToken || !form.shopId}
            label="Connect Etsy"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'etsy',
                  shopId,
                  apiKey: form.apiKey,
                  accessToken: form.accessToken,
                  etsyShopId: form.shopId,
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('Etsy')
              })
            }
          />
        </ProviderPanel>
      ) : null}

      {activeTab === 'custom_api' ? (
        <ProviderPanel
          ui={ui}
          title="How to sync from another CMS / custom feed"
          steps={[
            'Export or host a JSON product feed from your CMS (Wix, Squarespace, PrestaShop, custom site, etc.).',
            'Feed must be HTTPS JSON: an array of products, or { "products": [ ... ] }.',
            'Each product should include id/sku, title/name, price, stock/quantity, and optional images[].',
            'Paste the feed URL (and optional Bearer token) below, then connect.',
          ]}
          notes={[
            'Example item: { "id": "1", "title": "Bag", "price": 499, "stock": 10, "images": ["https://..."] }',
            'Use Spreadsheet import if your CMS only exports CSV.',
          ]}
          connection={connectionForTab}
          latestRun={latestFor(connectionForTab?.id)}
          busy={isMutating}
          shopId={shopId}
          onImportComplete={onImportComplete}
        >
          <CredentialFields
            ui={ui}
            fields={[
              { key: 'feedUrl', label: 'JSON feed URL', placeholder: 'https://example.com/products.json' },
              { key: 'accessToken', label: 'Bearer token (optional)', placeholder: '••••••••', secure: true },
            ]}
            form={form}
            onChange={setField}
          />
          <ConnectButton
            busy={isMutating}
            disabled={!form.feedUrl}
            label="Connect custom feed"
            onPress={() =>
              void dispatch(
                connectProviderThunk({
                  provider: 'custom_api',
                  shopId,
                  feedUrl: form.feedUrl,
                  accessToken: form.accessToken || '',
                }),
              ).then((result) => {
                if (connectProviderThunk.fulfilled.match(result)) handleConnected('Custom feed')
              })
            }
          />
        </ProviderPanel>
      ) : null}
    </YStack>
  )
}

function ProviderPanel({
  ui,
  title,
  steps,
  notes,
  connection,
  latestRun,
  busy,
  shopId,
  onImportComplete,
  children,
}: {
  ui: AppUiTokens
  title: string
  steps: string[]
  notes?: string[]
  connection: import('~/lib/catalog-sync/catalog-sync.type').CatalogSyncConnection | null
  latestRun: import('~/lib/catalog-sync/catalog-sync.type').CatalogSyncRun | null
  busy: boolean
  shopId: string
  onImportComplete?: () => void
  children: ReactNode
}) {
  const dispatch = useAppDispatch()
  const toast = useAppToast()

  return (
    <YStack gap="$3">
      <CatalogSyncInstructions ui={ui} title={title} steps={steps} notes={notes} />
      {connection ? (
        <CatalogSyncConnectionCard
          ui={ui}
          connection={connection}
          latestRun={latestRun}
          busy={busy}
          onSync={() => {
            void dispatch(
              syncCatalogNowThunk({ shopId, connectionId: connection.id, mode: 'full' }),
            ).then((result) => {
              if (syncCatalogNowThunk.fulfilled.match(result)) {
                const label =
                  CATALOG_SYNC_PROVIDER_META[connection.provider as Exclude<CatalogSyncHubTab, 'spreadsheet'>]
                    ?.label || connection.provider
                toast.show(`${label} sync finished`, { tone: 'success' })
                onImportComplete?.()
              }
            })
          }}
          onPause={() => {
            void dispatch(
              catalogConnectionActionThunk({
                shopId,
                connectionId: connection.id,
                action: 'pause',
              }),
            )
          }}
          onResume={() => {
            void dispatch(
              catalogConnectionActionThunk({
                shopId,
                connectionId: connection.id,
                action: 'resume',
              }),
            )
          }}
          onDisconnect={() => {
            void dispatch(
              catalogConnectionActionThunk({
                shopId,
                connectionId: connection.id,
                action: 'disconnect',
              }),
            ).then((result) => {
              if (catalogConnectionActionThunk.fulfilled.match(result)) {
                toast.show('Disconnected', { tone: 'success' })
              }
            })
          }}
        />
      ) : (
        <YStack gap="$3">{children}</YStack>
      )}
    </YStack>
  )
}

function CredentialFields({
  fields,
  form,
  onChange,
}: {
  ui: AppUiTokens
  fields: Array<{ key: string; label: string; placeholder: string; secure?: boolean }>
  form: FormState
  onChange: (key: string, value: string) => void
}) {
  return (
    <>
      {fields.map((field) => (
        <Field key={field.key} label={field.label}>
          <Input
            value={form[field.key] ?? ''}
            onChangeText={(value) => onChange(field.key, value)}
            placeholder={field.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={field.secure}
          />
        </Field>
      ))}
    </>
  )
}

function ConnectButton({
  busy,
  disabled,
  label,
  onPress,
}: {
  busy: boolean
  disabled: boolean
  label: string
  onPress: () => void
}) {
  return (
    <Button
      tone="primary"
      size="$3"
      borderRadius={999}
      disabled={busy || disabled}
      icon={busy ? <Spinner size="small" /> : <Icons.Link size={16} />}
      onPress={onPress}
    >
      {label}
    </Button>
  )
}
