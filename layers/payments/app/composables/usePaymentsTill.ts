// The till's parts wired together (PaymentsTill): the basket, the split, the sale, its payment step and
// linked tills, shared with the till's components by injection.
import type { InjectionKey, Ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { usePaymentsTillBasket, type TillPanelEntry } from './usePaymentsTillBasket'
import { usePaymentsTillLink } from './usePaymentsTillLink'
import { usePaymentsTillPayment } from './usePaymentsTillPayment'
import { usePaymentsTillSale } from './usePaymentsTillSale'
import { tillSaleState, type TillMoney } from './usePaymentsTillSaleState'
import type { TillPlace, TillRefusal } from './usePaymentsTillSession'
import { usePaymentsTillSplit } from './usePaymentsTillSplit'

export interface TillOptions {
  /** The modules whose panels to show; every panel the seller may use when absent. */
  modules: () => string[] | undefined
  /** Live mode: the panels as tabs, drawn larger. */
  live: () => boolean
  place: TillPlace
  refreshSession: () => Promise<unknown>
  panels: { data: Ref<{ panels: TillPanelEntry[] } | null | undefined>, refresh: () => Promise<unknown> }
  money: TillMoney
  refusal: Ref<TillRefusal | null>
  settled: (paid: { intentId: string, amountMinor: number }) => void
}

/** Whether the receipt sits beside the panels; where there is no room it is a sheet. */
function useTillLayout(live: () => boolean) {
  // Live mode keeps the receipt beside the tiles from 900px: on a tablet held upright it would take half
  // the screen, so it is a sheet there, with the total pinned at the foot.
  const wide = useMediaQuery(() => (live() ? '(min-width: 900px)' : '(min-width: 1024px)'))
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  const beside = computed(() => !mounted.value || wide.value)
  return { wide, beside }
}

/** In live mode each panel is a tab once there are two; its badge counts the lines it adds to the sale. */
function useTillTabs(o: TillOptions, basket: ReturnType<typeof usePaymentsTillBasket>) {
  const { t } = useT()
  const route = useRoute()
  const { panels, receipts, summaryOf } = basket
  const tabbed = computed(() => o.live() && panels.value.length > 1)
  const tab = ref<string | undefined>(undefined)
  // The first tab is shown until the seller picks another, so the till never opens on an empty panel.
  // Another screen may open it at a module's panel with `?panel=<module>`, such as the door sending a reservation.
  watch(panels, (now) => {
    if (now.some(p => p.id === tab.value)) return
    const asked = typeof route.query.panel === 'string' ? now.find(p => p.module === route.query.panel) : undefined
    tab.value = (asked ?? now[0])?.id
  }, { immediate: true })
  const tabs = computed(() => panels.value.map((p) => {
    const own = receipts[p.id]?.lines
    const lines = own?.length ? own.reduce((n, l) => n + l.quantity, 0) : summaryOf(p.id)?.lines.length ?? 0
    return { value: p.id, label: t(p.tab), icon: p.icon ?? undefined, badge: lines ? String(lines) : undefined, slot: 'panel' as const }
  }))
  return { tabbed, tab, tabs }
}

export function usePaymentsTill(o: TillOptions) {
  const { t } = useT()
  const { offer } = useUndo()
  const layout = useTillLayout(o.live)
  const state = tillSaleState()
  const locked = () => !!state.sale.value
  const basket = usePaymentsTillBasket({ loaded: o.panels.data, modules: o.modules, live: o.live, locked, refusal: o.refusal })
  watch(o.place.usable, (now) => { if (now && !o.panels.data.value) void o.panels.refresh() })
  const split = usePaymentsTillSplit({ summary: basket.summary, locked, shares: () => state.payment.value?.splits })
  const sale = usePaymentsTillSale({ state, basket, split, place: o.place, refreshSession: o.refreshSession, refusal: o.refusal, money: o.money, beside: () => layout.beside.value, settled: o.settled })
  const payment = usePaymentsTillPayment({ sale, basket, split, money: o.money, refusal: o.refusal })
  const linked = usePaymentsTillLink({ sale, basket, split })
  // The sale opens as a sheet where there is no room beside the panels.
  const sheet = ref(false)
  watch(state.sale, (now) => { sheet.value = !!now && !layout.wide.value })
  // Clearing takes the whole sale away at once, so the toast offers it back.
  function clearAll() {
    const { panels, inputs, pricing } = basket
    const kept = JSON.stringify({ inputs: Object.fromEntries(panels.value.map(p => [p.id, inputs[p.id] ?? null])), codes: pricing.codes, staff: pricing.staff })
    basket.emptyPanels()
    basket.added.value = null
    // The sheet would cover the toast that offers Undo.
    sheet.value = false
    offer(t('payments.screens.till.cleared'), () => {
      if (state.sale.value) return
      const was = JSON.parse(kept) as { inputs: Record<string, unknown>, codes: string[], staff: typeof pricing.staff }
      for (const p of panels.value) inputs[p.id] = was.inputs[p.id] ?? null
      pricing.codes = was.codes
      pricing.staff = was.staff
    })
  }
  // A sale being taken on a linked device, or answered by a reader, moves on at once. Not while this
  // device is itself taking it: its own answer carries the change to give, and comes first.
  const onSessionNews = () => { if (state.sale.value && !state.taking.value) void sale.check().catch(() => {}) }
  return { place: o.place, basket, split, sale, payment, linked, ...layout, ...useTillTabs(o, basket), sheet, clearAll, onSessionNews, money: o.money, refusal: o.refusal, live: o.live }
}

export type PaymentsTill = ReturnType<typeof usePaymentsTill>
export const PAYMENTS_TILL: InjectionKey<PaymentsTill> = Symbol('payments.till')
export const injectPaymentsTill = (): PaymentsTill => inject(PAYMENTS_TILL)!
