import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { coWorkRoutes } from '~/lib/routes'

export default function CoworkScheduleAlias() {
  return <SpaRedirect href={coWorkRoutes.schedule} />
}
