import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toFriendlySaleError } from '~/lib/sale-event/sale-event.errors'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "AdminSaleEvents"). */
  scope?: string
  /** Called when the user taps "Try again" — refetch / reset sale state here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for sale-event screens (admin management + vendor enrollment).
 * Any render error thrown inside a sale flow is caught here, logged, and surfaced
 * through the centralised `toFriendlySaleError` mapper so the user always sees a
 * meaningful message instead of a raw stack / Postgres code.
 */
export class SaleEventErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled sale error', {
      scope: this.props.scope ?? 'sale',
      message: toUserFacingError(error, 'Please try again.'),
      stack: error.stack,
      componentStack: info.componentStack,
      platform: Platform.OS,
    })
  }

  private handleRetry = () => {
    this.setState({ error: null })
    this.props.onReset?.()
  }

  render() {
    if (!this.state.error) return this.props.children

    const message = toFriendlySaleError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'This sale event hit a snag'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
