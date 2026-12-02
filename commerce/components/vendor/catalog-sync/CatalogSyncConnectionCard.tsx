import { Button, Icons, Spinner, Text, XStack, YStack } from '~/components/ui'
import type { CatalogSyncConnection, CatalogSyncRun } from '~/lib/catalog-sync/catalog-sync.type'
import type { AppUiTokens } from '~/lib/theme/app-ui'

type CatalogSyncConnectionCardProps = {
  ui: AppUiTokens
  connection: CatalogSyncConnection | null
  latestRun: CatalogSyncRun | null
  busy: boolean
  onSync: () => void
  onPause: () => void
  onResume: () => void
  onDisconnect: () => void
}

function formatWhen(value: string | null) {
  if (!value) return 'Never'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return value
  }
}

export function CatalogSyncConnectionCard({
  ui,
  connection,
  latestRun,
  busy,
  onSync,
  onPause,
  onResume,
  onDisconnect,
}: CatalogSyncConnectionCardProps) {
  if (!connection) return null

  const storeLabel = connection.store_domain || connection.store_base_url || 'Connected store'

  return (
    <YStack
      gap="$3"
      padding="$3"
      borderWidth={1}
      borderColor={ui.borderSubtle}
      borderRadius={16}
      backgroundColor={ui.surface}
    >
      <XStack alignItems="center" justifyContent="space-between" gap="$2" flexWrap="wrap">
        <YStack gap={2} flex={1} minWidth={180}>
          <Text fontSize={14} fontWeight="700" color={ui.text}>
            {storeLabel}
          </Text>
          <Text fontSize={12} color={ui.textSecondary}>
            Status: {connection.status}
            {connection.last_synced_at ? ` · Last sync ${formatWhen(connection.last_synced_at)}` : ''}
          </Text>
        </YStack>
        {busy ? <Spinner size="small" color={ui.brand} /> : null}
      </XStack>

      {connection.last_error ? (
        <Text fontSize={12} color={ui.error}>
          {connection.last_error}
        </Text>
      ) : null}

      {latestRun ? (
        <Text fontSize={12} color={ui.textMuted}>
          Latest run: {latestRun.status} · seen {latestRun.products_seen} · created{' '}
          {latestRun.created_count} · updated {latestRun.updated_count}
          {latestRun.error_count ? ` · errors ${latestRun.error_count}` : ''}
        </Text>
      ) : null}

      <XStack gap="$2" flexWrap="wrap">
        <Button
          size="$3"
          tone="primary"
          borderRadius={999}
          disabled={busy || connection.status === 'paused'}
          icon={<Icons.RefreshCw size={14} />}
          onPress={onSync}
        >
          Sync now
        </Button>
        {connection.status === 'paused' ? (
          <Button size="$3" tone="outline" borderRadius={999} disabled={busy} onPress={onResume}>
            Resume
          </Button>
        ) : (
          <Button size="$3" tone="outline" borderRadius={999} disabled={busy} onPress={onPause}>
            Pause
          </Button>
        )}
        <Button size="$3" tone="outline" borderRadius={999} disabled={busy} onPress={onDisconnect}>
          Disconnect
        </Button>
      </XStack>
    </YStack>
  )
}
