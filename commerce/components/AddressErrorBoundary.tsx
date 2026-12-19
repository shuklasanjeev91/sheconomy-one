import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyAddressError } from '~/lib/address/address.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  scope?: string
  onReset?: () => void
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for address-oriented screens. Catches render failures and
 * surfaces them through the centralised `toFriendlyAddressError` mapper.
 */
export class AddressErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled address error', {
      scope: this.props.scope ?? 'address',
      message: toUserFacingError(error, 'Please try again.'),
      stack: error.stack,
      componentStack: info.componentStack,
      platform: Platform.OS,
    })
  }

  private handleRetry = () => {
    // Remount children in-place — never full browser reload (keeps Vite SPA shell).
    this.setState({ error: null })
    this.props.onReset?.()
  }

  render() {
    if (!this.state.error) return this.props.children

    const message = toFriendlyAddressError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'Address management hit a snag'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
