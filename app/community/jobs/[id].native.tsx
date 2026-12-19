import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { JobDetailScreen } from '~/community/screens/JobDetailScreen'

export default function JobNativePage() {
  return (
    <AppErrorBoundary scope="Job">
      <JobDetailScreen />
    </AppErrorBoundary>
  )
}
