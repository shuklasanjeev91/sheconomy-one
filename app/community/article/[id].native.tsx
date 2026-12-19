import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { ArticleDetailScreen } from '~/community/screens/ArticleDetailScreen'

export default function ArticleNativePage() {
  return (
    <AppErrorBoundary scope="Article">
      <ArticleDetailScreen />
    </AppErrorBoundary>
  )
}
