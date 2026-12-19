import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyOrderError } from '~/lib/orders/order.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "Fulfillments", "FulfillmentDetail"). */
  scope?: string
  /** Called when the user taps "Try again" — refetch / reset fulfillment state here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for fulfillment / logistics screens. Any render error thrown
 * inside a fulfillment flow is caught here, logged, and surfaced through the
 * shared `toFriendlyOrderError` mapper so the user always sees a meaningful
 * message.
 */
export class FulfillmentErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled fulfillment error', {
      scope: this.props.scope ?? 'fulfillment',
      message: toUserFacingError(error, 'Please try again.'),
      stack: error.stack,
      componentStack: info.componentStack,
      platform: Platform.OS,
    })
  }

  private handleRetry = () => {
    // Remount children in-place — never full browser reload.
    this.setState({ error: null })
    this.props.onReset?.()
  }

  render() {
    if (!this.state.error) return this.props.children

    const message = toFriendlyOrderError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'Couldn’t load fulfillment'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
