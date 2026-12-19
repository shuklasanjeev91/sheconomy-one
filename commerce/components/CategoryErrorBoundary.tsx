import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { toFriendlyCategoryError } from '~/lib/listing/listing-categories.errors'
import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toUserFacingError } from '~/lib/errors/user-facing'

type Props = {
  children: ReactNode
  /** Optional label for crash reports (e.g. "AdminCategories"). */
  scope?: string
  /** Called when the user taps "Try again" — refetch / reset category state here. */
  onReset?: () => void
  /** Heading shown above the friendly error message. */
  title?: string
}

type State = {
  error: Error | null
}

/**
 * Error boundary for category-oriented screens. Any render error thrown inside
 * a category flow is caught here, logged, and surfaced through the centralised
 * `toFriendlyCategoryError` mapper so the user always sees a meaningful message.
 */
export class CategoryErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled category error', {
      scope: this.props.scope ?? 'category',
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

    const message = toFriendlyCategoryError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? 'This category hit a snag'}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
