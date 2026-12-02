// The kit desk (S6): a scan opens a loan, or ticks a line of the loan already open; check-out sends
// the ticked promised lines with their condition and who is collecting, return the ticked out lines.
import type { DeskLine, DeskLoan } from '../../shared/desk'
import type { Condition, OverrideReason } from '../../shared/states'

export type DeskMode = 'out' | 'back'
export interface LineChoice { on: boolean, condition: Condition, quantity: number | null, lost: boolean, fault: string }

export function useKitDesk() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const mode = ref<DeskMode>('out')
  const code = ref('')
  const loan = ref<DeskLoan | null>(null)
  const collector = ref<string | undefined>()
  const overrideReason = ref<OverrideReason | undefined>()
  const choices = reactive<Record<string, LineChoice>>({})
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)

  const waiting = computed(() => (loan.value?.lines ?? []).filter(l => !l.withLineId && l.state === (mode.value === 'out' ? 'promised' : 'out')))
  const ticked = computed(() => waiting.value.filter(l => choices[l.id]?.on))
  const unmet = computed(() => mode.value === 'out' ? ticked.value.filter(l => l.needs.some(n => !n.met)) : [])

  function reset(l: DeskLine): LineChoice {
    return { on: false, condition: l.condition, quantity: l.tracking === 'counted' ? l.quantity - l.returnedQuantity : null, lost: false, fault: '' }
  }
  async function load(id: string) {
    const query = collector.value ? { collector: collector.value } : {}
    loan.value = (await $api<{ loan: DeskLoan }>(`/api/inventory/desk/loans/${id}`, { query })).loan
    for (const l of loan.value.lines) choices[l.id] = choices[l.id] ?? reset(l)
  }

  const matches = (l: DeskLine, typed: string) => l.tag.toLowerCase() === typed.toLowerCase() || typed.endsWith(`/console/inventory/items/${l.itemId}`)

  // I6: a line of the open loan in the other mode says so; a scan that opens another loan names it.
  function wrongMode(typed: string): boolean {
    const other = loan.value?.lines.find(l => !l.withLineId && matches(l, typed) && l.state === (mode.value === 'out' ? 'out' : 'promised'))
    if (other) toast.add({ title: t(mode.value === 'out' ? 'inventory.desk.already-out' : 'inventory.desk.not-out-yet'), color: 'warning' })
    return !!other
  }

  // A tag or label on the open loan ticks its line; anything else opens the loan it belongs to.
  async function scan() {
    const typed = code.value.trim()
    if (!typed) return
    refusal.value = null
    const line = waiting.value.find(l => matches(l, typed))
    try {
      if (line) choices[line.id]!.on = true
      else if (!wrongMode(typed)) await open(typed)
      code.value = ''
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }
  async function open(typed: string) {
    const before = loan.value?.id
    collector.value = undefined
    await load((await $api<{ loanId: string }>('/api/inventory/desk/scan', { query: { code: typed } })).loanId)
    if (before && loan.value && loan.value.id !== before) toast.add({ title: t('inventory.desk.opened', { borrower: loan.value.borrower }) })
  }
  watch(collector, () => { if (loan.value) void load(loan.value.id) })

  async function send() {
    if (!loan.value || !ticked.value.length) return
    refusal.value = null
    busy.value = true
    const id = loan.value.id
    try {
      if (mode.value === 'out') {
        await $api(`/api/inventory/desk/loans/${id}/check-out`, { method: 'POST', body: { lines: ticked.value.map(l => ({ lineId: l.id, condition: choices[l.id]!.condition })), collectorAccountId: collector.value ?? null, overrideReason: overrideReason.value ?? null } })
      }
      else {
        await $api(`/api/inventory/desk/loans/${id}/return`, { method: 'POST', body: { lines: ticked.value.map(l => ({ lineId: l.id, ...choices[l.id]!, on: undefined, fault: choices[l.id]!.fault || null })) } })
      }
      toast.add({ title: t(mode.value === 'out' ? 'inventory.desk.checked-out' : 'inventory.desk.returned', { count: ticked.value.length }), color: 'success' })
      for (const l of ticked.value) Object.assign(choices[l.id]!, reset(l))
      overrideReason.value = undefined
      await load(id)
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    finally {
      busy.value = false
    }
  }

  return { mode, code, loan, collector, overrideReason, choices, refusal, busy, waiting, ticked, unmet, scan, send }
}
