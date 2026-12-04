import {
  fetchConnectionState,
  type ProfileConnectionState,
} from '~/community/lib/network'

const EMPTY: ProfileConnectionState = {
  status: 'none',
  connectionId: null,
  isSender: false,
}

let viewerId: string | null = null
const states = new Map<string, ProfileConnectionState>()
const inflight = new Map<string, Promise<ProfileConnectionState>>()
const listeners = new Map<string, Set<() => void>>()

function emit(targetUserId: string) {
  const set = listeners.get(targetUserId)
  if (!set) return
  for (const listener of set) listener()
}

function emitAll() {
  for (const targetUserId of listeners.keys()) {
    emit(targetUserId)
  }
}

export function getConnectionStateSnapshot(
  targetUserId?: string | null,
): ProfileConnectionState {
  if (!targetUserId) return EMPTY
  return states.get(targetUserId) ?? EMPTY
}

export function hasConnectionState(targetUserId?: string | null): boolean {
  if (!targetUserId) return false
  return states.has(targetUserId)
}

export function setConnectionState(targetUserId: string, state: ProfileConnectionState) {
  states.set(targetUserId, state)
  emit(targetUserId)
}

/** Update every cached author row that points at this connection id (e.g. accept from Network). */
export function patchConnectionById(
  connectionId: string,
  next: ProfileConnectionState | 'clear',
) {
  for (const [targetUserId, current] of states) {
    if (current.connectionId !== connectionId) continue
    if (next === 'clear') {
      states.set(targetUserId, EMPTY)
    } else {
      states.set(targetUserId, next)
    }
    emit(targetUserId)
  }
}

export function subscribeConnectionState(
  targetUserId: string | null | undefined,
  listener: () => void,
) {
  if (!targetUserId) return () => {}

  let set = listeners.get(targetUserId)
  if (!set) {
    set = new Set()
    listeners.set(targetUserId, set)
  }
  set.add(listener)
  return () => {
    set!.delete(listener)
    if (set!.size === 0) listeners.delete(targetUserId)
  }
}

export function resetConnectionStatusStore() {
  viewerId = null
  states.clear()
  inflight.clear()
  emitAll()
}

function switchViewer(nextViewerId: string | null) {
  if (nextViewerId === viewerId) return
  viewerId = nextViewerId
  states.clear()
  inflight.clear()
  emitAll()
}

/**
 * Load (or reuse) connection status for one author.
 * Parallel callers for the same target coalesce into a single RPC.
 * Cached snapshots are returned immediately so sibling feed cards stay aligned.
 */
export async function ensureConnectionState(
  nextViewerId: string | null | undefined,
  targetUserId: string | null | undefined,
  options?: { force?: boolean },
): Promise<ProfileConnectionState> {
  if (!targetUserId) return EMPTY

  switchViewer(nextViewerId ?? null)

  if (!viewerId) {
    states.set(targetUserId, EMPTY)
    emit(targetUserId)
    return EMPTY
  }

  if (viewerId === targetUserId) {
    const self: ProfileConnectionState = {
      status: 'self',
      connectionId: null,
      isSender: false,
    }
    states.set(targetUserId, self)
    emit(targetUserId)
    return self
  }

  if (!options?.force && states.has(targetUserId)) {
    return states.get(targetUserId)!
  }

  const pending = inflight.get(targetUserId)
  if (pending) return pending

  const promise = fetchConnectionState(viewerId, targetUserId)
    .then((next) => {
      states.set(targetUserId, next)
      emit(targetUserId)
      return next
    })
    .finally(() => {
      inflight.delete(targetUserId)
    })

  inflight.set(targetUserId, promise)
  return promise
}
