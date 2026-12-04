import { RequireAuth } from '~/components/auth/RequireAuth'
import { RewardsHubScreen } from '~/commerce/screens/RewardsHubScreen'

export default function RewardsRoute() {
  return (
    <RequireAuth redirectTo="/rewards">
      <RewardsHubScreen />
    </RequireAuth>
  )
}
