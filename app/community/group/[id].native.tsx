import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { GroupScreen } from '~/community/screens/GroupScreen'

export default function GroupNativePage() {
  return (
    <AppErrorBoundary scope="Group">
      <GroupScreen />
    </AppErrorBoundary>
  )
}
