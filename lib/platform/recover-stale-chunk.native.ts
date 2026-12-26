/**
 * Native bundles do not load Vite deploy chunks. Importing this module must
 * never touch `window.addEventListener` — that call crashes iOS and Android
 * at launch with "undefined is not a function".
 */

export function isStaleChunkError(_error: unknown): boolean {
  return false
}

export function clearStaleChunkReloadGuard(): void {}

export function recoverStaleChunk(_error?: unknown): boolean {
  return false
}

export function installStaleChunkRecovery(): void {}
