import { useEffect } from 'react'
import { Platform } from 'react-native'

import { useAppToast } from '~/components/ui/useAppToast'
import {
  Spinner,
  Text,
  XStack,
  YStack,
} from '~/components/ui/chrome'
import { PageCenter } from '~/components/layout/FullWidthLayout'
import { CatalogSyncHubContent } from '~/commerce/components/vendor/catalog-sync/CatalogSyncHubContent'
import { useAppLayout } from '~/hooks/useAppLayout'
import { setCatalogSyncTab } from '~/lib/catalog-sync/catalog-sync.store'
import { loadShopListings } from '~/lib/listing/listing.store'
import { useAppDispatch, useAppSelector } from '~/lib/store/hooks'
import { useAppUi } from '~/lib/theme/useAppUi'

/**
 * Full-page seller dashboard for migrating / syncing catalog from
 * Shopify, WooCommerce, spreadsheet, or (soon) other marketplaces.
 */
export function VendorCatalogSyncScreen() {
  const ui = useAppUi()
  const dispatch = useAppDispatch()
  const toast = useAppToast()
  const { isDesktop, safeBottom } = useAppLayout()
  const shop = useAppSelector((s) => s.shop.currentShop)
  const isLoadingMyShops = useAppSelector((s) => s.shop.isLoadingMyShops)
  const myShopsLoaded = useAppSelector((s) => s.shop.myShopsLoaded)

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const catalogSync = params.get('catalog_sync')
    if (!catalogSync) return

    if (catalogSync === 'connected') {
      const provider = params.get('provider')
      dispatch(setCatalogSyncTab(provider === 'woocommerce' ? 'woocommerce' : 'shopify'))
      toast.show('Store connected', {
        tone: 'success',
        message: 'Catalog sync is running. Use Sync now anytime from this page.',
      })
      if (shop?.id) void dispatch(loadShopListings({ shopId: shop.id }))
    } else if (catalogSync === 'error') {
      toast.show('Could not connect store', {
        tone: 'danger',
        message: params.get('message') || 'Authorization failed.',
      })
    }

    params.delete('catalog_sync')
    params.delete('provider')
    params.delete('message')
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`
    window.history.replaceState({}, '', next)
  }, [dispatch, shop?.id, toast])

  if (!shop && (isLoadingMyShops || !myShopsLoaded)) {
    return (
      <PageCenter>
        <Spinner size="large" />
      </PageCenter>
    )
  }

  if (!shop) {
    return (
      <YStack flex={1} alignItems="center" justifyContent="center" padding="$6" gap="$3" minHeight={360}>
        <Text fontSize={18} fontWeight="800" color={ui.text}>
          Create a shop first
        </Text>
        <Text fontSize={14} color={ui.textSecondary} textAlign="center" maxWidth={420}>
          You need an active shop before you can sync products from Shopify, WooCommerce, or a spreadsheet.
        </Text>
      </YStack>
    )
  }

  return (
    <YStack
      flex={1}
      paddingHorizontal={isDesktop ? 28 : 16}
      paddingTop={isDesktop ? 24 : 16}
      paddingBottom={24 + safeBottom}
      gap="$4"
      maxWidth="100%"
      width="100%"
      alignSelf="stretch"
    >
      <YStack gap="$2">
        <Text fontSize={isDesktop ? 28 : 24} fontWeight="800" color={ui.text} letterSpacing={-0.5}>
          Sync products & inventory
        </Text>
        <Text fontSize={14} color={ui.textSecondary} lineHeight={21} width="100%">
          Bring listings from your existing website or marketplace into SHEconomy. Enter your store
          details below, connect once, then use Sync now whenever you want an update. Stock keeps
          updating automatically while the connection is active.
        </Text>
      </YStack>

      <XStack
        gap="$3"
        flexWrap="wrap"
        padding="$3"
        borderRadius={16}
        borderWidth={1}
        borderColor={ui.borderSubtle}
        backgroundColor={ui.surface}
      >
        {[
          'Choose your source (Shopify, WooCommerce, or spreadsheet)',
          'Enter the store details we ask for',
          'Connect — we import products and images',
          'Use Sync now anytime; inventory stays updated in the background',
        ].map((item, index) => (
          <YStack key={item} flex={1} minWidth={160} gap="$1.5">
            <Text fontSize={11} fontWeight="800" color={ui.brand}>
              STEP {index + 1}
            </Text>
            <Text fontSize={13} color={ui.textSecondary} lineHeight={18}>
              {item}
            </Text>
          </YStack>
        ))}
      </XStack>

      <YStack
        padding={isDesktop ? '$4' : '$3'}
        borderRadius={20}
        borderWidth={1}
        borderColor={ui.borderSubtle}
        backgroundColor={ui.surface}
        gap="$2"
      >
        <CatalogSyncHubContent
          ui={ui}
          shopId={shop.id}
          isDesktop={isDesktop}
          onImportComplete={() => {
            void dispatch(loadShopListings({ shopId: shop.id }))
          }}
        />
      </YStack>
    </YStack>
  )
}
