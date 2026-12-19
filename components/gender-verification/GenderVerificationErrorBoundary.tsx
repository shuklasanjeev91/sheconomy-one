import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toFriendlyGenderError } from '~/lib/gender-verification'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "Modal" or "Screen"). */
  scope?: string
  /** Called when the user taps "Try again" — reset the verification flow here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for the gender-verification flow. Any render error thrown while
 * loading the model, running liveness/blink detection, talking to the camera, or
 * submitting the session is caught here, logged, and surfaced through
 * `toFriendlyGenderError` so the user always sees a meaningful message — including
 * the "step back from the camera" hint for 413 / image-too-large failures.
 *
 * Mirrors `NsfwErrorBoundary`; scoped to the gender-verification module.
 */
export class GenderVerificationErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled gender-verification error', {
      scope: this.props.scope ?? 'gender-verification',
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

    const message = toFriendlyGenderError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'Verification couldn’t continue'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
