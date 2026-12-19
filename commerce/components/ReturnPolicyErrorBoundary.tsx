import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { DevOnlyErrorFallback } from '~/components/DevOnlyErrorFallback'
import { logger } from '~/lib/api'
import { toFriendlyReturnPolicyError } from '~/lib/return-policy/return-policy.errors'
import { RETURN_POLICY_UI_COPY } from '~/lib/return-policy/return-policy-ui.copy'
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

export class ReturnPolicyErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error('Unhandled return policy error', {
      scope: this.props.scope ?? 'return-policy',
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

    const message = toFriendlyReturnPolicyError(this.state.error)

    return (
      <DevOnlyErrorFallback
        title={this.props.title ?? RETURN_POLICY_UI_COPY.hubErrorTitle}
        message={message}
        onRetry={this.handleRetry}
      />
    )
  }
}
