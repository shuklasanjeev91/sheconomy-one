import { createElement } from 'react'

import { SoftLoadFallback } from '~/components/brand/SoftLoadFallback'

declare global {
  // eslint-disable-next-line no-var
  var __SHECONOMY_SUSPENSE_FALLBACK__: ReturnType<typeof createElement> | undefined
}

/**
 * Web: One may wrap screens in Suspense when ONE_SUSPEND_ROUTES=1.
 * Soft shell only — never a spinner / never blank-white fallback={null}.
 */
globalThis.__SHECONOMY_SUSPENSE_FALLBACK__ = createElement(SoftLoadFallback)
