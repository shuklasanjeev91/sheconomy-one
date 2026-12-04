/**
 * In-memory keyed status store so every card/button for the same entity
 * (user, shop, group, …) shares one snapshot. Sibling CTAs stay aligned after
 * follow / join / connect mutations.
 */
export function createKeyedStatusStore<T>(empty: T) {
  let viewerId: string | null = null
  const states = new Map<string, T>()
  const inflight = new Map<string, Promise<T>>()
  const listeners = new Map<string, Set<() => void>>()

  function emit(key: string) {
    const set = listeners.get(key)
    if (!set) return
    for (const listener of set) listener()
  }

  function emitAll() {
    for (const key of listeners.keys()) emit(key)
  }

  function switchViewer(nextViewerId: string | null) {
    if (nextViewerId === viewerId) return
    viewerId = nextViewerId
    states.clear()
    inflight.clear()
    emitAll()
  }

  function getSnapshot(key?: string | null): T {
    if (!key) return empty
    return states.get(key) ?? empty
  }

  function has(key?: string | null): boolean {
    if (!key) return false
    return states.has(key)
  }

  function set(key: string, state: T) {
    states.set(key, state)
    emit(key)
  }

  function subscribe(key: string | null | undefined, listener: () => void) {
    if (!key) return () => {}
    let setListeners = listeners.get(key)
    if (!setListeners) {
      setListeners = new Set()
      listeners.set(key, setListeners)
    }
    setListeners.add(listener)
    return () => {
      setListeners!.delete(listener)
      if (setListeners!.size === 0) listeners.delete(key)
    }
  }

  function reset() {
    viewerId = null
    states.clear()
    inflight.clear()
    emitAll()
  }

  async function ensure(
    nextViewerId: string | null | undefined,
    key: string | null | undefined,
    fetch: (viewerId: string, entityId: string) => Promise<T>,
    options?: { force?: boolean; emptyWhenLoggedOut?: T },
  ): Promise<T> {
    if (!key) return empty

    switchViewer(nextViewerId ?? null)

    if (!viewerId) {
      const loggedOut = options?.emptyWhenLoggedOut ?? empty
      states.set(key, loggedOut)
      emit(key)
      return loggedOut
    }

    if (!options?.force && states.has(key)) {
      return states.get(key)!
    }

    const pending = inflight.get(key)
    if (pending) return pending

    const promise = fetch(viewerId, key)
      .then((next) => {
        states.set(key, next)
        emit(key)
        return next
      })
      .finally(() => {
        inflight.delete(key)
      })

    inflight.set(key, promise)
    return promise
  }

  return {
    getSnapshot,
    has,
    set,
    subscribe,
    reset,
    ensure,
    getViewerId: () => viewerId,
    switchViewer,
  }
}
