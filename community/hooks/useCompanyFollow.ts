import { useCallback, useEffect, useState } from 'react'

import {
  ensureCompanyFollowState,
  getCompanyFollowSnapshot,
  hasCompanyFollowState,
  resetCompanyFollowStatusStore,
  setCompanyFollowState,
  subscribeCompanyFollowState,
  type CompanyFollowStatus,
} from '~/community/lib/company-follow-status-store'
import {
  followCompany,
  unfollowCompany,
  type CompanyPage,
} from '~/community/lib/companies'
import { useSupabase } from '~/providers/SupabaseProvider'

const EMPTY: CompanyFollowStatus = { isFollowing: false, isManager: false }

/** Accepts a loaded page or a bare id so suggestion rows can follow without fetching the page. */
export function useCompanyFollow(company?: CompanyPage | string | null) {
  const { user, isLoading: authLoading } = useSupabase()
  const companyId = typeof company === 'string' ? company : company?.id ?? null
  const [state, setState] = useState<CompanyFollowStatus>(() =>
    getCompanyFollowSnapshot(companyId),
  )
  const [isLoading, setIsLoading] = useState(() => !hasCompanyFollowState(companyId))
  const [isToggling, setIsToggling] = useState(false)

  useEffect(() => {
    return subscribeCompanyFollowState(companyId, () => {
      setState(getCompanyFollowSnapshot(companyId))
    })
  }, [companyId])

  const load = useCallback(
    async (options?: { force?: boolean }) => {
      if (!user || !companyId) {
        if (!user) resetCompanyFollowStatusStore()
        setState(EMPTY)
        setIsLoading(false)
        return
      }

      const soft = hasCompanyFollowState(companyId) && !options?.force
      if (!soft) setIsLoading(true)
      try {
        const next = await ensureCompanyFollowState(user.id, companyId, {
          force: options?.force,
        })
        setState(next)
      } catch {
        setState(EMPTY)
      } finally {
        setIsLoading(false)
      }
    },
    [companyId, user],
  )

  useEffect(() => {
    if (authLoading) return
    void load()
  }, [authLoading, load])

  const toggle = useCallback(async () => {
    if (!user || !companyId) return { error: 'Sign in to follow' }
    setIsToggling(true)
    const wasFollowing = state.isFollowing
    setCompanyFollowState(companyId, {
      isFollowing: !wasFollowing,
      isManager: state.isManager,
    })
    const result = wasFollowing
      ? await unfollowCompany(companyId, user.id)
      : await followCompany(companyId, user.id)
    setIsToggling(false)
    if (result.error) {
      setCompanyFollowState(companyId, {
        isFollowing: wasFollowing,
        isManager: state.isManager,
      })
    }
    return result
  }, [companyId, state.isFollowing, state.isManager, user])

  return {
    isFollowing: state.isFollowing,
    isManager: state.isManager,
    isLoading: authLoading || isLoading,
    isToggling,
    isAuthenticated: !!user,
    toggle,
  }
}
