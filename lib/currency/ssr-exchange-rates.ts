import type { ExchangeRateTable } from '~/lib/currency/exchange-rate-math'
import { ensureExchangeRatesLoaded, getExchangeRateTable } from '~/lib/currency/exchange-rates'
import { setDisplayCurrencyPreferences } from '~/lib/currency/display-currency'

export const SSR_EXCHANGE_RATES_KEY = '__sheconomyExchangeRates'

function isRateTable(value: unknown): value is ExchangeRateTable {
  if (!value || typeof value !== 'object') return false
  const table = value as ExchangeRateTable
  return Boolean(table.base && table.rates && typeof table.rates === 'object')
}

/** Read rates embedded for the current SSR response / first client paint. */
export function peekSsrExchangeRates(): ExchangeRateTable | null {
  const embedded = (globalThis as Record<string, unknown>)[SSR_EXCHANGE_RATES_KEY]
  if (isRateTable(embedded)) return embedded
  return getExchangeRateTable()
}

/** Keep SSR HTML and the first client paint on the same converted prices. */
export function publishSsrExchangeRates(table: ExchangeRateTable | null) {
  if (typeof window !== 'undefined') return
  if (table) {
    ;(globalThis as Record<string, unknown>)[SSR_EXCHANGE_RATES_KEY] = table
  }
}

/**
 * Load FX rates before SSR money formatting so listing/shop/category HTML
 * matches the shopper currency the client will hydrate.
 */
export async function primeSsrCommerceMoney(): Promise<ExchangeRateTable | null> {
  if (typeof window !== 'undefined') return getExchangeRateTable()
  setDisplayCurrencyPreferences({
    preferredCurrency: 'INR',
    locale: 'en-IN',
    convertEnabled: true,
  })
  const table = await ensureExchangeRatesLoaded()
  publishSsrExchangeRates(table)
  return table
}

export function serializeSsrExchangeRates(table: ExchangeRateTable | null): string | null {
  if (!table) return null
  return JSON.stringify(table).replace(/</g, '\\u003c')
}
