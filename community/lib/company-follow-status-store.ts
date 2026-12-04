import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'
import {
  fetchCompanyFollowState,
  fetchManagedCompanyIds,
} from '~/community/lib/companies'

export type CompanyFollowStatus = {
  isFollowing: boolean
  isManager: boolean
}

const EMPTY: CompanyFollowStatus = { isFollowing: false, isManager: false }

const store = createKeyedStatusStore<CompanyFollowStatus>(EMPTY)

export const getCompanyFollowSnapshot = store.getSnapshot
export const hasCompanyFollowState = store.has
export const setCompanyFollowState = store.set
export const subscribeCompanyFollowState = store.subscribe
export const resetCompanyFollowStatusStore = store.reset

async function fetchCompanyFollowStatus(
  viewerId: string,
  companyId: string,
): Promise<CompanyFollowStatus> {
  const [state, managedIds] = await Promise.all([
    fetchCompanyFollowState(companyId, viewerId),
    fetchManagedCompanyIds(viewerId),
  ])
  return {
    isFollowing: state.isFollowing,
    isManager: managedIds.has(companyId),
  }
}

export async function ensureCompanyFollowState(
  viewerId: string | null | undefined,
  companyId: string | null | undefined,
  options?: { force?: boolean },
): Promise<CompanyFollowStatus> {
  return store.ensure(viewerId, companyId, fetchCompanyFollowStatus, options)
}
