import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { PublicProfileScreen } from '~/community/screens/PublicProfileScreen'

export default function ProfileNativePage() {
  return (
    <AppErrorBoundary scope="Profile">
      <PublicProfileScreen />
    </AppErrorBoundary>
  )
}
