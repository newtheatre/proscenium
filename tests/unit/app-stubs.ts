// Stands in for the Nuxt auto-imports an app composable reads, so its own logic runs in the unit tier.
import { computed, reactive, ref, toValue } from 'vue'
import { vi } from 'vitest'

export interface Refusal { reason: string, remedy?: string, status?: number }
export interface ApiCall { path: string, options?: { method?: string, body?: unknown, headers?: Record<string, string>, query?: unknown } }

/** The calls and toasts a composable made, with `fail` and `reply` steering what the API answers. */
export function stubApp<T>(initial: T, answer: { fail?: (path: string, method?: string) => Refusal | undefined, reply?: (path: string, method?: string) => unknown } = {}) {
  const calls: ApiCall[] = []
  const toasts: { title?: string, description?: string, color?: string }[] = []
  const offers: { message: string, undo: () => Promise<void> }[] = []
  const data = ref(initial)
  const refreshes = { count: 0 }
  const $api = async (path: string, options?: ApiCall['options']) => {
    calls.push({ path, options })
    const refused = answer.fail?.(path, options?.method)
    if (refused) throw refused
    return answer.reply?.(path, options?.method) ?? {}
  }
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('toValue', toValue)
  vi.stubGlobal('useNuxtApp', () => ({ $api }))
  vi.stubGlobal('useT', () => ({ t: (key: string, values?: Record<string, unknown>) => values ? `${key} ${JSON.stringify(values)}` : key }))
  vi.stubGlobal('useToast', () => ({ add: (toast: (typeof toasts)[number]) => toasts.push(toast) }))
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e as Refusal }))
  vi.stubGlobal('useUndo', () => ({ offer: (message: string, undo: () => Promise<void>) => offers.push({ message, undo }) }))
  vi.stubGlobal('useMoneyText', () => ({ money: (minor: number, currency: string) => `${currency} ${(minor / 100).toFixed(2)}` }))
  vi.stubGlobal('useRoute', () => ({ query: {} }))
  vi.stubGlobal('useAPI', async () => ({ data, status: ref('success'), error: ref(null), refresh: async () => { refreshes.count++ } }))
  return { calls, toasts, offers, data, refreshes }
}
