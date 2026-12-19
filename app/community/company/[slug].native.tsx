import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { CompanyPageScreen } from '~/community/screens/CompanyPageScreen'

export default function CompanyNativePage() {
  return (
    <AppErrorBoundary scope="Company">
      <CompanyPageScreen />
    </AppErrorBoundary>
  )
}
