import { createKeyedStatusStore } from '~/lib/create-keyed-status-store'
import { fetchShopFollowState } from '~/commerce/lib/shop-follows'

export type ShopFollowStatus = {
  isFollowing: boolean
  error: string | null
}

const EMPTY: ShopFollowStatus = { isFollowing: false, error: null }

const store = createKeyedStatusStore<ShopFollowStatus>(EMPTY)

export const getShopFollowSnapshot = store.getSnapshot
export const hasShopFollowState = store.has
export const setShopFollowState = store.set
export const subscribeShopFollowState = store.subscribe
export const resetShopFollowStatusStore = store.reset

export async function ensureShopFollowState(
  viewerId: string | null | undefined,
  shopId: string | null | undefined,
  options?: { force?: boolean },
): Promise<ShopFollowStatus> {
  return store.ensure(viewerId, shopId, fetchShopFollowState, options)
}
