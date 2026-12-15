// What the till sells: each panel's input, the codes and discounts on the whole sale, and the receipt
// they add up to, priced by the server shortly after the seller stops changing them.
import type { Component, Ref } from 'vue'
import type { PanelReceipt, Pricing, ReceiptGroup, ReceiptLine, Totals } from '../../shared/till'
import type { TillFilled, TillRefusal } from './usePaymentsTillSession'

export interface TillPanelEntry { id: string, module: string, label: string, tab: string, icon: string | null, panel: string, livePanel: string | null }
export interface TillPanel extends TillPanelEntry { component: Component, takesPricing: boolean }

export interface TillBasketOptions {
  loaded: Ref<{ panels: TillPanelEntry[] } | null | undefined>
  /** The modules whose panels to show; every panel the seller may use when absent. */
  modules: () => string[] | undefined
  live: () => boolean
  /** A payment is being taken: the panels are locked and the total is the payment's own. */
  locked: () => boolean
  refusal: Ref<TillRefusal | null>
}

// The savings on the sale are a group of their own at the foot, each taken off the total.
export const SAVINGS = 'payments.savings'
const isFilled = (value: unknown) => value !== null && value !== undefined
const PRICE_AFTER = 300 // not-policy: a pause in typing before the total is asked again

/** The panels in use, what each holds, and the codes and discounts the seller added to the sale. */
function useTillPanels(o: TillBasketOptions) {
  // Panel components are registered globally, so they are looked up on the app: resolveComponent only
  // works while a component is set up, and the panels are worked out again after a refresh.
  const { vueApp } = useNuxtApp()
  const panels = computed<TillPanel[]>(() => (o.loaded.value?.panels ?? []).flatMap((p) => {
    const modules = o.modules()
    if (modules && !modules.includes(p.module)) return []
    const component = vueApp.component((o.live() && p.livePanel) || p.panel)
    // Only a panel that declares `pricing` is given it, so it never lands on another's markup.
    return component ? [{ ...p, component, takesPricing: 'pricing' in ((component as { props?: object }).props ?? {}) }] : []
  }))
  const inputs = reactive<Record<string, unknown>>({})
  const filled = computed<TillFilled[]>(() => panels.value.filter(p => isFilled(inputs[p.id])).map(p => ({ basket: p.id, input: inputs[p.id] })))
  // Codes the customer gave and discounts picked from the till's list (the unified promotions design).
  // The server prices every panel with them; a panel is given them only to send on what it takes elsewhere.
  const pricing = reactive<Pricing>({ codes: [], staff: [] })
  const pricingOf = (p: Pricing) => (p.codes.length || p.staff.length ? { codes: p.codes, staff: p.staff.map(s => ({ promotionId: s.promotionId, ...(s.reason ? { reason: s.reason } : {}) })) } : undefined)
  const pricingFor = (panel: { takesPricing: boolean } | undefined) => (panel?.takesPricing ? pricingOf(pricing) : undefined)
  function emptyPanels() {
    for (const p of panels.value) inputs[p.id] = null
    pricing.codes = []
    pricing.staff = []
  }
  // What each panel says of its own lines; a panel that says nothing is shown by the server's summary.
  const receipts = reactive<Record<string, PanelReceipt | null>>({})
  return { panels, inputs, filled, pricing, pricingOf, pricingFor, emptyPanels, receipts }
}
type TillPanels = ReturnType<typeof useTillPanels>

/** The server's total, asked again after a pause, with the panels' own lines standing in meanwhile. */
function useTillTotals(o: TillBasketOptions, base: TillPanels) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { filled, pricing, pricingOf, receipts } = base
  const summary = ref<Totals | null>(null)
  const summing = ref(false)
  const stale = ref(false)
  let asked = 0
  async function sum() {
    const ask = ++asked
    if (o.locked()) {
      stale.value = false
      summing.value = false
      return
    }
    if (!filled.value.length) {
      summary.value = null
      o.refusal.value = null
      stale.value = false
      return
    }
    summing.value = true
    try {
      const answer = await $api<Totals>('/api/payments/till/summary', { method: 'POST', body: { panels: filled.value, pricing: pricingOf(pricing) } })
      if (ask !== asked) return
      summary.value = answer
      o.refusal.value = null
    }
    catch (e) {
      if (ask !== asked) return
      summary.value = null
      o.refusal.value = toRefusal(e)
    }
    finally {
      if (ask === asked) {
        summing.value = false
        stale.value = false
      }
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  watch([filled, () => pricing.codes.length + pricing.staff.length], () => {
    stale.value = true
    clearTimeout(timer)
    timer = setTimeout(sum, PRICE_AFTER)
  }, { deep: true })
  onBeforeUnmount(() => clearTimeout(timer))
  const summaryOf = (id: string) => summary.value?.panels.find(p => p.basket === id) ?? null
  // Where every filled panel gives its own lines, they stand in for the total being asked for, so a press shows at once.
  const estimate = computed(() => {
    let total = 0
    for (const f of filled.value) {
      const own = receipts[f.basket]
      if (!own) return null
      total += own.lines.reduce((sum, l) => sum + l.amountMinor, 0)
    }
    return total
  })
  const total = computed(() => ((stale.value || summing.value) ? estimate.value : null) ?? summary.value?.amountMinor ?? 0)
  // The discount box tries each code or discount against the sale before it is added.
  async function price(next: Pricing) {
    summary.value = await $api<Totals>('/api/payments/till/summary', { method: 'POST', body: { panels: filled.value, pricing: pricingOf(next) } })
    Object.assign(pricing, next)
  }
  return { summary, summing, stale, sum, summaryOf, total, price }
}

/** The receipt's groups, one for each panel in the sale and the savings at the foot, and what was last added. */
function useTillReceipt(o: TillBasketOptions, base: TillPanels, totals: ReturnType<typeof useTillTotals>) {
  const { t } = useT()
  const { panels, inputs, receipts } = base
  const { summary, stale, summing, summaryOf } = totals
  const savingsGroup = computed<ReceiptGroup | null>(() => {
    const savings = summary.value?.savings ?? []
    if (!savings.length || stale.value || summing.value) return null
    return { id: SAVINGS, label: t('payments.screens.till.savings'), icon: 'i-lucide-ticket-percent', note: null, counted: false, lines: savings.map((v, i) => ({ key: String(i), label: v.code ? t('payments.screens.till.saving-code', { label: v.label, code: v.code }) : v.label, quantity: 1, amountMinor: -v.amountMinor })) }
  })
  const groups = computed<ReceiptGroup[]>(() => panels.value.flatMap<ReceiptGroup>((p) => {
    if (!isFilled(inputs[p.id])) return []
    const own = receipts[p.id]
    const lines: ReceiptLine[] = own?.lines.length ? own.lines : (summaryOf(p.id)?.lines ?? []).map((l, i) => ({ key: String(i), label: l.label, quantity: 1, amountMinor: l.amountMinor }))
    return lines.length ? [{ id: p.id, label: t(p.tab), icon: p.icon, lines, note: own?.note ?? null, counted: !!own?.lines.length }] : []
  }).concat(savingsGroup.value ? [savingsGroup.value] : []))
  const countOf = (list: ReceiptGroup[]) => list.filter(g => g.id !== SAVINGS).reduce((sum, g) => sum + (g.counted ? g.lines.reduce((n, l) => n + l.quantity, 0) : g.lines.length), 0)
  // While a payment is taken the receipt keeps the lines it is for, as they were when it started.
  const held = ref<ReceiptGroup[] | null>(null)
  const shown = computed(() => (o.locked() ? held.value ?? [] : groups.value))
  const count = computed(() => countOf(shown.value))
  // The last thing added, by whichever panel said so most recently.
  const added = ref<{ label: string, undo: () => void } | null>(null)
  function said(id: string, receipt: PanelReceipt | null) {
    receipts[id] = receipt
    if (receipt && 'added' in receipt) added.value = receipt.added ?? null
  }
  function undoAdded() {
    added.value?.undo()
    added.value = null
  }
  // The panels' other ways to finish, at the console's till only: live mode takes payment and nothing else.
  const panelActions = computed(() => (o.live() ? [] : panels.value.flatMap(p => (isFilled(inputs[p.id]) ? receipts[p.id]?.actions ?? [] : []))))
  // A panel may need the receipt's email before its part is paid for.
  const receiptNeeded = computed(() => panels.value.some(p => isFilled(inputs[p.id]) && receipts[p.id]?.needsReceipt))
  return { groups, held, shown, count, added, said, undoAdded, panelActions, receiptNeeded }
}

export function usePaymentsTillBasket(o: TillBasketOptions) {
  const base = useTillPanels(o)
  const totals = useTillTotals(o, base)
  return { ...base, ...totals, ...useTillReceipt(o, base, totals) }
}

export type TillBasket = ReturnType<typeof usePaymentsTillBasket>
