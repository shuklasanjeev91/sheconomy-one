import { SpaRedirect } from '~/components/navigation/SpaRedirect'
import { coWorkRoutes } from '~/lib/routes'

/** Alias so /cowork lands on the Co-Work home instead of a blank shell. */
export default function CoworkIndexAlias() {
  return <SpaRedirect href={coWorkRoutes.home} />
}
