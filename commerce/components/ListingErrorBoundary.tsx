import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyListingError } from '~/lib/listing/listing.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "CreateListing"). */
  scope?: string
  /** Called when the user taps "Try again" — refetch / reset listing state here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for listing-oriented screens. Any render error thrown inside a
 * listing flow is caught here, logged, and surfaced through the centralised
 * `toFriendlyListingError` mapper so the user always sees a meaningful message.
 */
export class ListingErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled listing error', {
      scope: this.props.scope ?? 'listing',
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

    const message = toFriendlyListingError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'This listing hit a snag'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
