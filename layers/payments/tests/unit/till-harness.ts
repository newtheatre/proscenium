// Stands in for the Nuxt auto-imports the till's composables read, so their own logic runs in the unit
// tier: the API answers from a table, and lifecycle hooks, toasts and realtime rooms are recorded.
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { vi } from 'vitest'
import { deviceKept } from '../../../core/app/utils/device-kept'
import type { YourSession } from '../../shared/sessions'
import type { Offer, Totals } from '../../shared/till'
import { usePaymentsTill, type PaymentsTill } from '../../app/composables/usePaymentsTill'
import type { TillPanelEntry } from '../../app/composables/usePaymentsTillBasket'
import { usePaymentsTillSession, type TillRefusal } from '../../app/composables/usePaymentsTillSession'

export interface Call { path: string, method: string, body?: Record<string, unknown>, headers?: Record<string, string> }
type Answer = unknown | ((call: Call) => unknown)
export interface Room { channel: string, on: (data: unknown, meta: { from: string | null, kept: boolean }) => void, grant?: { value: string | null }, sent: unknown[], asked: number, connected: { value: boolean }, refused: { value: boolean }, devices: { value: { id: string, name: string, accountId: string }[] } }

/** A refusal as the API throws it. */
export const refused = (code: string, reason = code) => ({ code, reason })

export function stubTill(answers: Record<string, Answer> = {}, query: Record<string, string> = {}) {
  const calls: Call[] = []
  const toasts: { id?: string, title?: string, description?: string, color?: string }[] = []
  const removed: (string | number)[] = []
  const offers: { message: string, undo: () => unknown }[] = []
  const life = { mounted: [] as (() => void)[], unmounted: [] as (() => void)[] }
  const rooms: Room[] = []
  const stored = new Map<string, string>()
  const replaced: Record<string, unknown>[] = []
  const confirmations = { answer: true as boolean | { ticked: boolean } }
  const refreshed = { nuxtData: 0 }
  const components: Record<string, object> = {}
  const $api = async (path: string, options: { method?: string, body?: Record<string, unknown>, headers?: Record<string, string> } = {}) => {
    const call = { path, method: options.method ?? 'GET', body: options.body, headers: options.headers }
    calls.push(call)
    const answer = answers[`${call.method} ${path}`]
    const value = typeof answer === 'function' ? (answer as (c: Call) => unknown)(call) : answer
    if (value && typeof value === 'object' && 'code' in value && 'reason' in value) throw value
    return value ?? {}
  }
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('watch', watch)
  vi.stubGlobal('nextTick', nextTick)
  vi.stubGlobal('onMounted', (fn: () => void) => life.mounted.push(fn))
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => life.unmounted.push(fn))
  vi.stubGlobal('refreshNuxtData', async () => { refreshed.nuxtData++ })
  vi.stubGlobal('useNuxtApp', () => ({ $api, vueApp: { component: (name: string) => components[name] } }))
  vi.stubGlobal('useT', () => ({ t: (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key) }))
  vi.stubGlobal('useToast', () => ({ add: (toast: (typeof toasts)[number]) => (toasts.push(toast), { id: toast.id ?? `toast-${toasts.length}` }), remove: (id: string | number) => removed.push(id) }))
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e as { code?: string, reason: string } }))
  vi.stubGlobal('useUndo', () => ({ offer: (message: string, undo: () => unknown) => offers.push({ message, undo }) }))
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => !!confirmations.answer, confirmTicked: async () => confirmations.answer }))
  vi.stubGlobal('useRoute', () => ({ path: '/live/till', query }))
  vi.stubGlobal('useRouter', () => ({ replace: (to: { query: Record<string, unknown> }) => replaced.push(to.query) }))
  vi.stubGlobal('deviceKept', deviceKept)
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v), removeItem: (k: string) => void stored.delete(k) })
  vi.stubGlobal('useRealtime', (channel: string, on: Room['on'], options: { grant?: { value: string | null } } = {}) => {
    const room: Room = { channel, on, grant: options.grant, sent: [], asked: 0, connected: ref(true), refused: ref(false), devices: ref([{ id: 'here', name: 'Laptop', accountId: 'a' }]) }
    rooms.push(room)
    return { connected: room.connected, refused: room.refused, devices: room.devices, deviceName: ref('Laptop'), deviceId: () => 'here', send: (data: unknown) => room.sent.push(data), ask: () => { room.asked++ }, rename: () => {} }
  })
  return { calls, toasts, removed, offers, life, rooms, stored, replaced, confirmations, refreshed, components, answers }
}
export type TillStubs = ReturnType<typeof stubTill>

/** Runs what the till registered for its mounting, in order. */
export const mount = (stubs: TillStubs) => { for (const fn of stubs.life.mounted.splice(0)) fn() }
/** Lets every awaited answer and watcher settle. */
export async function settle() {
  for (let i = 0; i < 6; i++) {
    await nextTick()
    await Promise.resolve()
  }
}

export const sessionOf = (over: Partial<YourSession> = {}): YourSession => ({ mayOpen: true, mayViewAll: false, cashTaken: true, session: null, waiting: [], awaiting: [], ...over })
export const openSession = (spaceId: string | null = 'stalls'): YourSession['session'] => ({ handlesCash: true, id: 'ses_1', spaceId, place: null, pointLabel: 'Till', openedAt: 1, state: 'open', floatMinor: 0, expectedCashMinor: 0, currency: 'GBP' })
export const money = { currency: ref('GBP'), money: (minor: number) => `£${(minor / 100).toFixed(2)}`, toMinor: (major: number) => Math.round(major * 100), toMajor: (minor: number) => minor / 100 }

// A till with one panel of programmes, the ways to pay below, and a session open unless one is given.
export const cash: Offer = { providerAccountId: 'cash1', provider: 'cash', label: 'Cash', method: 'cash', mode: 'live' }
export const reader: Offer = { providerAccountId: 'sumup1', provider: 'sumup', label: 'SumUp', method: 'card_reader', mode: 'test', askContactless: true, readers: [{ id: 'r1', label: 'Front desk' }] }
export const other: Offer = { providerAccountId: 'cash1', provider: 'cash', label: 'Cash', method: 'other_attested', mode: 'live' }
export const programmes: TillPanelEntry = { id: 'gallery', module: 'gallery', label: 'gallery.label', tab: 'gallery.tab', icon: null, panel: 'GalleryPanel', livePanel: null }
export const bar: TillPanelEntry = { id: 'bar', module: 'bar', label: 'bar.label', tab: 'bar.tab', icon: 'i-lucide-beer', panel: 'BarPanel', livePanel: null }
export const totals: Totals = { amountMinor: 600, panels: [{ basket: 'gallery', amountMinor: 600, lines: [{ label: 'Programme', amountMinor: 600, quantity: 2 }] }] }
export const intent = (over: Record<string, unknown> = {}) => ({ state: 'open', amountMinor: 600, currency: 'GBP', paidMinor: 0, waiting: false, ...over })

export function answers(over: Record<string, unknown> = {}) {
  return {
    'POST /api/payments/till/summary': totals,
    'GET /api/payments/till/methods': { methods: [reader, cash, other] },
    'POST /api/payments/till/sale': { intentId: 'int_1', amountMinor: 600 },
    'GET /api/payments/intents/int_1': intent(),
    ...over,
  }
}

export function makeTill(stubs: TillStubs, over: { session?: YourSession, live?: boolean, panels?: TillPanelEntry[] } = {}) {
  stubs.components.GalleryPanel = {}
  stubs.components.BarPanel = {}
  const session = ref<YourSession | null>(over.session ?? sessionOf({ session: openSession() }))
  const refusal = ref<TillRefusal | null>(null)
  const settled: { intentId: string, amountMinor: number }[] = []
  const counts = { refreshed: 0 }
  const refreshSession = async () => { counts.refreshed++ }
  const box: { till?: PaymentsTill } = {}
  const place = usePaymentsTillSession({ session, refusal, refreshSession, filled: () => box.till!.basket.filled.value, onNews: () => box.till!.onSessionNews() })
  box.till = usePaymentsTill({ modules: () => undefined, live: () => !!over.live, place, refreshSession, panels: { data: ref({ panels: over.panels ?? [programmes] }), refresh: async () => {} }, money, refusal, settled: paid => settled.push(paid) })
  return { till: box.till, session, refusal, settled, counts }
}
