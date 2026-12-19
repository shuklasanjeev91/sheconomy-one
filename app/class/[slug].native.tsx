import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { ProgramScreen } from '~/class/screens/ProgramScreen'

export default function ProgramNativePage() {
  return (
    <AppErrorBoundary scope="Program">
      <ProgramScreen />
    </AppErrorBoundary>
  )
}
