import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyListingError } from '~/lib/listing/listing.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "PublishListing"). */
  scope?: string
  /** Called when the user taps "Try again" — reset publish state / retry here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for the listing publication flow. Any render error thrown
 * while publishing is caught here, logged, and surfaced through the shared
 * `toFriendlyListingError` mapper so the user always sees a meaningful message
 * instead of a blank screen mid-publish.
 */
export class ListingPublishErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled listing publish error', {
      scope: this.props.scope ?? 'listing-publish',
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
        title={this.props.title ?? "We couldn't publish this listing"}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
