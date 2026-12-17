import { resolveAppOrigin } from '~/config/app-origin'

const FIXTURE_HOST = 'staging-fixtures.invalid'
const FIXTURE_PATH = /^\/preview-fixtures\/(linen-tote|planter|earrings)\.png$/

/** The inert fixture hostname is never fetched. Resolve only known fixture
 * assets onto the currently configured isolated web origin. Production does
 * not resolve fixtures, even if somebody imports a fixture URL accidentally.
 * undefined = an ordinary non-fixture URL; null = a rejected fixture.
 */
export function resolvePreviewFixtureImageUrl(value: string): string | null | undefined {
  const trimmed = value.trim()
  const appOrigin = resolveAppOrigin()
  let candidate: URL
  try {
    candidate = new URL(trimmed, appOrigin)
  } catch {
    return undefined
  }
  const fixture = candidate.hostname === FIXTURE_HOST ||
    (candidate.origin === appOrigin && candidate.pathname.startsWith('/preview-fixtures/'))
  if (!fixture) return undefined
  if (process.env.EXPO_PUBLIC_APP_ENV === 'production' ||
      !FIXTURE_PATH.test(candidate.pathname) ||
      candidate.username || candidate.password || candidate.search || candidate.hash) return null
  return appOrigin + candidate.pathname
}
