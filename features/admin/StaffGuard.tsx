import type { ReactNode } from 'react'
import { usePathname } from 'one'

import { AuthSignInFlow } from '~/components/auth/AuthSignInFlow'
import { AccessDenied } from '~/components/auth/RouteGuard'
import { PageCenter } from '~/components/layout'
import { Spinner, YStack } from '~/components/ui'
import { useAuth } from '~/hooks/useAuth'
import { useProfile } from '~/hooks/useProfile'

import { canAccessStaffConsole, readStaffRole } from '~/features/admin/staff-console'

/** Keep the admin Slot mounted so One does not rewrite `/admin` to another child route. */
function HiddenSlot({ children }: { children: ReactNode }) {
  return (
    <YStack display="none" aria-hidden>
      {children}
    </YStack>
  )
}

/** Admin chrome only — members and vendors never enter. */
export function StaffGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { profile, isLoading: profileLoading } = useProfile()
  const isChecking = authLoading || (isAuthenticated && profileLoading)

  if (isChecking) {
    return (
      <>
        <HiddenSlot>{children}</HiddenSlot>
        <PageCenter>
          <Spinner size="large" />
        </PageCenter>
      </>
    )
  }

  if (!isAuthenticated) {
    return (
      <>
        <HiddenSlot>{children}</HiddenSlot>
        <AuthSignInFlow returnTo={pathname || '/admin'} />
      </>
    )
  }

  const role = readStaffRole(profile?.role)
  if (!canAccessStaffConsole(role)) {
    return (
      <>
        <HiddenSlot>{children}</HiddenSlot>
        <AccessDenied
          message="You don't have permission to access this area."
          homeHref="/"
        />
      </>
    )
  }

  return <>{children}</>
}
