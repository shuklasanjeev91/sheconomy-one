import { forwardRef } from 'react'
import type { GetProps } from 'tamagui'
import { Spinner as TSpinner } from 'tamagui'

type SpinnerProps = GetProps<typeof TSpinner>

/**
 * App Spinner is a no-op — storefront must never show loaders.
 * Call sites can keep `<Spinner />` for API compatibility; nothing paints.
 */
export const Spinner = forwardRef<any, SpinnerProps>(function Spinner(_props, _ref) {
  return null
})

Spinner.displayName = 'Spinner'
