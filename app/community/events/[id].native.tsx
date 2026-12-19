import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { EventDetailScreen } from '~/community/screens/EventDetailScreen'

export default function EventNativePage() {
  return (
    <AppErrorBoundary scope="Event">
      <EventDetailScreen />
    </AppErrorBoundary>
  )
}
