import { Platform } from 'react-native'

const RELOAD_GUARD_KEY = 'sheconomy:chunk-reload'
const RELOAD_GUARD_MS = 30_000

function canUseBrowserReload(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.location?.reload === 'function' &&
    typeof window.addEventListener === 'function'
  )
}

declare global {
  // eslint-disable-next-line no-var
  var __SHECONOMY_RECOVER_STALE_CHUNK__: ((error?: unknown) => boolean) | undefined
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '')
  }
  return String(error ?? '')
}

/** True when a deploy left this tab holding chunk URLs that no longer exist. */
export function isStaleChunkError(error: unknown): boolean {
  const message = errorMessage(error)
  return (
    /Failed to fetch dynamically imported module/i.test(message) ||
    /error loading dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Unable to preload CSS/i.test(message)
  )
}

function readGuard(): number {
  try {
    const raw = sessionStorage.getItem(RELOAD_GUARD_KEY)
    const value = raw ? Number(raw) : 0
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

function writeGuard(at: number): void {
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(at))
  } catch {
    // Private mode can block sessionStorage; still attempt one reload.
  }
}

/** Drop the reload guard after a healthy paint so the next deploy can recover. */
export function clearStaleChunkReloadGuard(): void {
  if (typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.removeItem(RELOAD_GUARD_KEY)
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Reload once when a tab tries to import a chunk from a previous deploy.
 * Returns true when a reload was started.
 */
export function recoverStaleChunk(error?: unknown): boolean {
  if (!canUseBrowserReload()) return false
  if (error !== undefined && !isStaleChunkError(error)) return false

  const last = readGuard()
  if (last && Date.now() - last < RELOAD_GUARD_MS) return false

  writeGuard(Date.now())
  window.location.reload()
  return true
}

let installed = false

/** Catch route and lazy-import failures that would otherwise paint a blank tab. */
export function installStaleChunkRecovery(): void {
  if (installed || !canUseBrowserReload()) return
  installed = true
  globalThis.__SHECONOMY_RECOVER_STALE_CHUNK__ = recoverStaleChunk

  window.addEventListener('vite:preloadError', (event) => {
    const preloadEvent = event as Event & { payload?: unknown }
    if (recoverStaleChunk(preloadEvent.payload ?? preloadEvent)) {
      event.preventDefault()
    }
  })

  window.addEventListener('unhandledrejection', (event) => {
    if (recoverStaleChunk(event.reason)) event.preventDefault()
  })
}

try {
  installStaleChunkRecovery()
} catch {
  // A missing browser API must not take down native launch.
}
