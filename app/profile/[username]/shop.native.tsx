import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { ProfileShopScreen } from '~/community/screens/ProfileShopScreen'

export default function ProfileShopNativePage() {
  return (
    <AppErrorBoundary scope="ProfileShop">
      <ProfileShopScreen />
    </AppErrorBoundary>
  )
}
