import type { ExchangeRateTable } from '~/lib/currency/exchange-rate-math'

type Listener = () => void

let memoryTable: ExchangeRateTable | null = null
let snapshotVersion = 0
const listeners = new Set<Listener>()

function readEmbeddedRates(): ExchangeRateTable | null {
  const embedded = (globalThis as Record<string, unknown>).__sheconomyExchangeRates
  if (!embedded || typeof embedded !== 'object') return null
  const table = embedded as ExchangeRateTable
  if (!table.base || !table.rates || typeof table.rates !== 'object') return null
  return table
}

const embeddedRates = readEmbeddedRates()
if (embeddedRates) memoryTable = embeddedRates

function notify() {
  snapshotVersion += 1
  for (const listener of listeners) listener()
}

export function subscribeExchangeRates(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getExchangeRatesVersion() {
  return snapshotVersion
}

export function getExchangeRateTable(): ExchangeRateTable | null {
  if (!memoryTable) {
    const embedded = readEmbeddedRates()
    if (embedded) memoryTable = embedded
  }
  return memoryTable
}

export function setExchangeRateTableMemory(table: ExchangeRateTable | null) {
  memoryTable = table
  if (typeof window === 'undefined') {
    if (table) {
      ;(globalThis as Record<string, unknown>).__sheconomyExchangeRates = table
    }
  }
  notify()
}

export function seedExchangeRatesForTests(table: ExchangeRateTable | null) {
  setExchangeRateTableMemory(table)
}
