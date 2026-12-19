import { useCallback, useEffect, useState } from 'react'

import {
  ensureConnectionState,
  getConnectionStateSnapshot,
  hasConnectionState,
  resetConnectionStatusStore,
  setConnectionState,
  subscribeConnectionState,
} from '~/community/lib/connection-status-store'
import {
  removeConnection,
  respondToConnection,
  sendConnectionRequest,
  type ProfileConnectionState,
} from '~/community/lib/network'
import { useSupabase } from '~/providers/SupabaseProvider'

const EMPTY: ProfileConnectionState = {
  status: 'none',
  connectionId: null,
  isSender: false,
}

export function useProfileConnection(targetUserId?: string | null) {
  const { user, isLoading: authLoading } = useSupabase()
  const [state, setState] = useState<ProfileConnectionState>(() =>
    getConnectionStateSnapshot(targetUserId),
  )
  const [isLoading, setIsLoading] = useState(() => !hasConnectionState(targetUserId))
  const [isActing, setIsActing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return subscribeConnectionState(targetUserId, () => {
      setState(getConnectionStateSnapshot(targetUserId))
    })
  }, [targetUserId])

  const reload = useCallback(
    async (options?: { force?: boolean }) => {
      if (!targetUserId) {
        setState(EMPTY)
        setIsLoading(false)
        return
      }

      const soft = hasConnectionState(targetUserId) && !options?.force
      if (!soft) setIsLoading(true)
      setError(null)

      try {
        const next = await ensureConnectionState(user?.id, targetUserId, {
          force: options?.force,
        })
        setState(next)
      } catch {
        setState(EMPTY)
        setError('Could not load connection status')
      } finally {
        setIsLoading(false)
      }
    },
    [targetUserId, user?.id],
  )

  useEffect(() => {
    if (authLoading) return
    if (!user?.id) {
      resetConnectionStatusStore()
      setState(EMPTY)
      setIsLoading(false)
      return
    }
    void reload()
  }, [authLoading, reload, user?.id])

  const connect = useCallback(async () => {
    if (!user || !targetUserId) {
      return { error: 'Sign in to connect' }
    }

    setIsActing(true)
    setError(null)
    const result = await sendConnectionRequest(user.id, targetUserId)
    setIsActing(false)

    if (result.error) {
      setError(result.error)
      return result
    }

    const next: ProfileConnectionState = {
      status: 'pending_sent',
      connectionId: result.connectionId,
      isSender: true,
    }
    setConnectionState(targetUserId, next)
    setState(next)
    return result
  }, [targetUserId, user])

  const accept = useCallback(async () => {
    if (!state.connectionId || !targetUserId || !user) return { error: 'Missing connection' }

    setIsActing(true)
    setError(null)
    const result = await respondToConnection(state.connectionId, 'accepted')
    if (!result.error) {
      // Accepting a connection also follows them (same Follow ↔ Connect link).
      const { ensureFollowing } = await import('~/community/lib/follow-connect-link')
      await ensureFollowing(user.id, targetUserId)
    }
    setIsActing(false)

    if (result.error) {
      setError(result.error)
      return result
    }

    const next: ProfileConnectionState = {
      ...state,
      status: 'connected',
    }
    setConnectionState(targetUserId, next)
    setState(next)
    return result
  }, [state, targetUserId, user])

  const ignore = useCallback(async () => {
    if (!state.connectionId || !targetUserId) return { error: 'Missing connection' }

    setIsActing(true)
    setError(null)
    const result = await respondToConnection(state.connectionId, 'rejected')
    setIsActing(false)

    if (result.error) {
      setError(result.error)
      return result
    }

    setConnectionState(targetUserId, EMPTY)
    setState(EMPTY)
    return result
  }, [state.connectionId, targetUserId])

  // Remove an accepted connection (disconnect) or withdraw a pending outgoing
  // request — both simply delete the underlying connection row.
  const remove = useCallback(async () => {
    if (!state.connectionId || !targetUserId) return { error: 'Missing connection' }

    setIsActing(true)
    setError(null)
    const result = await removeConnection(state.connectionId)
    setIsActing(false)

    if (result.error) {
      setError(result.error)
      return result
    }

    setConnectionState(targetUserId, EMPTY)
    setState(EMPTY)
    return result
  }, [state.connectionId, targetUserId])

  return {
    user,
    isAuthenticated: !!user,
    isLoading: authLoading || isLoading,
    isActing,
    error,
    state,
    connect,
    accept,
    ignore,
    disconnect: remove,
    withdraw: remove,
    reload: () => reload({ force: true }),
  }
}
