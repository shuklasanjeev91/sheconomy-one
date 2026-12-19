import { createContext, type Context } from 'react'

/**
 * Keep React context identity stable across Vite HMR module copies.
 * Duplicate provider modules otherwise remount children against a new
 * context object and crash with "must be used within …Provider".
 */
export function createSharedContext<T>(key: string, defaultValue: T): Context<T> {
  const store = globalThis as typeof globalThis & Record<string, Context<T> | undefined>
  const existing = store[key]
  if (existing) return existing
  const created = createContext(defaultValue)
  store[key] = created
  return created
}
