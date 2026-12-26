import { SpaRedirect } from '~/components/navigation/SpaRedirect'

/** Legacy security-alert links used `/security`; the live screen is settings. */
export default function SecurityAliasRoute() {
  return <SpaRedirect href="/settings/security" />
}
