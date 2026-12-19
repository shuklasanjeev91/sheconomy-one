import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { coWorkRoutes } from '~/lib/routes'

export default function CoworkJoinAlias() {
  return <SpaRedirect href={coWorkRoutes.join} />
}
