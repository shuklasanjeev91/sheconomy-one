import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { coWorkRoutes } from '~/lib/routes'

export default function CoworkMeetingsAlias() {
  return <SpaRedirect href={coWorkRoutes.meetings} />
}
