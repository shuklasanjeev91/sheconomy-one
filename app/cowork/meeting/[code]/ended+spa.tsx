import { useLayoutEffect } from 'react'
import { useLocalSearchParams, useParams, usePathname } from 'one'

import { AppErrorBoundary } from '~/components/AppErrorBoundary'
import { ScreenCenter } from '~/components/layout'
import { Text } from '~/components/ui'
import { MeetingEndedScreen } from '~/co-work/screens/MeetingEndedScreen'
import { closeInstantMeetingSession } from '~/co-work/lib/instant-meeting-session'
import { clearGlobalSession } from '~/lib/session/global-session'
import { coWorkRoutes } from '~/lib/routes'
import { navigateApp } from '~/lib/platform/navigate'
import { safeDecodeURIComponent } from '~/lib/url/safe-decode'

function readRouteParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function useMeetingCode(): string {
  const routeParams = useParams<{ code?: string | string[] }>()
  const localParams = useLocalSearchParams<{ code?: string | string[] }>()
  const pathname = usePathname() ?? ''
  const fromParams =
    readRouteParam(routeParams.code) || readRouteParam(localParams.code)
  if (fromParams) return fromParams
  const match = pathname.match(/\/co-?work\/meeting\/([^/?#]+)/i)
  return match?.[1] ? safeDecodeURIComponent(match[1], match[1]) : ''
}

/** Dedicated meeting-ended landing after host ends (or host-leave ends) the room. */
export default function CoWorkMeetingEndedRoute() {
  const code = useMeetingCode()

  // Tear down InstantMeetingHost before paint. An effect-only close left one
  // chromeless blank frame on iPad (session still "open" → shell chromeless,
  // overlay opacity/layout race → white void + stray Back button / AI FAB).
  useLayoutEffect(() => {
    closeInstantMeetingSession()
    clearGlobalSession()
  }, [])

  if (!code) {
    return (
      <ScreenCenter backgroundColor="#D81B60">
        <Text color="#fff" fontWeight="700" fontSize={16} textAlign="center" paddingHorizontal="$6">
          This meeting has ended.
        </Text>
      </ScreenCenter>
    )
  }

  return (
    <AppErrorBoundary scope="CoWorkMeetingEnded" alwaysShowError>
      <MeetingEndedScreen onDone={() => navigateApp(coWorkRoutes.home)} />
    </AppErrorBoundary>
  )
}
