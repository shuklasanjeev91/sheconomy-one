import { useLoader } from 'one'

import { homeLoader, HomeScreen } from '~/commerce/screens/HomeScreen'

export async function loader() {
  return homeLoader()
}

/**
 * Store home SSR so preview HTML paints the marketplace shell instead of an
 * empty SPA body. Native keeps `index.native.tsx`.
 */
export default function StoreHomePage() {
  const result = useLoader(loader)
  return (
    <HomeScreen
      data={result?.data ?? null}
      error={result?.error ?? null}
      loading={false}
    />
  )
}
