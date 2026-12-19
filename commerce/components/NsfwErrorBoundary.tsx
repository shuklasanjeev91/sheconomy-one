import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyNsfwError } from '~/lib/nsfwjs/nsfw.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "ImageUpload"). */
  scope?: string
  /** Called when the user taps "Try again" — reset the upload/analysis flow here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for the NSFW image-safety flow. Any render error thrown while
 * checking or uploading images (model load failure, analysis error, rejected
 * content surfaced as a thrown error) is caught here, logged, and surfaced
 * through `toFriendlyNsfwError` so the user always sees a meaningful message.
 *
 * Mirrors `ListingErrorBoundary`; scoped to the NSFW module.
 */
export class NsfwErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled NSFW moderation error', {
      scope: this.props.scope ?? 'nsfw',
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

    const message = toFriendlyNsfwError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'Image safety check failed'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
