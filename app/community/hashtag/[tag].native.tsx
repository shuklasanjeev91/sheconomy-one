import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { HashtagFeedScreen } from '~/community/screens/HashtagFeedScreen'

export default function HashtagNativePage() {
  return (
    <AppErrorBoundary scope="Hashtag">
      <HashtagFeedScreen />
    </AppErrorBoundary>
  )
}
