import { Platform } from 'react-native'

import { Icons, ScrollView, Text, XStack, YStack } from '~/components/ui'
import { ViewportOverlay } from '~/components/layout/ViewportOverlay'
import { CatalogSyncHubContent } from '~/commerce/components/vendor/catalog-sync/CatalogSyncHubContent'
import { useLockBodyScroll } from '~/hooks/useLockBodyScroll'
import { resetCatalogSync } from '~/lib/catalog-sync/catalog-sync.store'
import { overlayBackdropStyle, overlayPanelStyle } from '~/lib/layout/styles'
import { resetBulkImport } from '~/lib/listing/listing-bulk-import.store'
import { useAppDispatch } from '~/lib/store/hooks'
import type { AppUiTokens } from '~/lib/theme/app-ui'

const PANEL_WIDTH = 760

type VendorBulkImportDrawerProps = {
  ui: AppUiTokens
  open: boolean
  isDesktop: boolean
  shopId: string
  safeBottom: number
  onClose: () => void
  onImportComplete?: () => void
}

export function VendorBulkImportDrawer({
  ui,
  open,
  isDesktop,
  shopId,
  safeBottom,
  onClose,
  onImportComplete,
}: VendorBulkImportDrawerProps) {
  const dispatch = useAppDispatch()
  useLockBodyScroll(open)

  if (!open) return null

  const panelPositionStyle = overlayPanelStyle()

  function handleClose() {
    dispatch(resetBulkImport())
    dispatch(resetCatalogSync())
    onClose()
  }

  return (
    <ViewportOverlay>
      <YStack
        backgroundColor="rgba(0,0,0,0.5)"
        zIndex={100000}
        cursor="pointer"
        style={overlayBackdropStyle()}
        onPress={handleClose}
      />
      <YStack
        width={isDesktop ? PANEL_WIDTH : '100%'}
        maxWidth="100%"
        backgroundColor={ui.background}
        borderLeftWidth={isDesktop ? 1 : 0}
        borderLeftColor={ui.borderSubtle}
        zIndex={100001}
        style={panelPositionStyle}
      >
        <XStack
          alignItems="center"
          justifyContent="space-between"
          paddingHorizontal="$4"
          paddingVertical="$3"
          borderBottomWidth={1}
          borderBottomColor={ui.borderSubtle}
          backgroundColor={ui.surface}
        >
          <XStack alignItems="center" gap="$2">
            <Icons.Upload size={18} color={ui.brand} />
            <Text fontSize={16} fontWeight="800" color={ui.text}>
              Migrate / sync catalog
            </Text>
          </XStack>
          <YStack
            width={36}
            height={36}
            borderRadius={999}
            alignItems="center"
            justifyContent="center"
            cursor="pointer"
            hoverStyle={{ backgroundColor: ui.surfaceMuted }}
            onPress={handleClose}
          >
            <Icons.X size={20} color={ui.textSecondary} />
          </YStack>
        </XStack>

        <ScrollView
          flex={1}
          showsVerticalScrollIndicator={false}
          style={Platform.OS === 'web' ? ({ overflowY: 'auto', minHeight: 0 } as const) : undefined}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 24 + safeBottom,
          }}
        >
          <CatalogSyncHubContent
            ui={ui}
            shopId={shopId}
            isDesktop={isDesktop}
            onImportComplete={onImportComplete}
          />
        </ScrollView>
      </YStack>
    </ViewportOverlay>
  )
}
