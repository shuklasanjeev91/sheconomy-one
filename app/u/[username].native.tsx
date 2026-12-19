import { useLocalSearchParams } from 'one'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { CreatorHubScreen } from '~/commerce/screens/CreatorHubScreen'

export default function CreatorHubRoute() {
  const params = useLocalSearchParams<{ username?: string | string[] }>()
  const raw = params.username
  const username = Array.isArray(raw) ? raw[0] ?? '' : raw ?? ''
  return (
    <AppErrorBoundary scope="CreatorHub">
      <CreatorHubScreen username={username} />
    </AppErrorBoundary>
  )
}
