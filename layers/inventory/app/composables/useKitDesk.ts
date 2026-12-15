// The kit desk (S6): a scan opens a loan, or ticks a line of the loan already open; check-out sends
// the ticked promised lines with their condition and who is collecting, return the ticked out lines.
import type { DeskLine, DeskLoan } from '../../shared/desk'
import type { Condition, OverrideReason } from '../../shared/states'
import { deskMatches as matches, openingFor, type DeskMode } from '../utils/desk'

export type { DeskMode }
export interface LineChoice { on: boolean, condition: Condition, quantity: number | null, lost: boolean, fault: string }

const reset = (l: DeskLine): LineChoice => ({ on: false, condition: l.condition, quantity: l.tracking === 'counted' ? l.quantity - l.returnedQuantity : null, lost: false, fault: '' })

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

  async function load(id: string) {
    const query = collector.value ? { collector: collector.value } : {}
    loan.value = (await $api<{ loan: DeskLoan }>(`/api/inventory/desk/loans/${id}`, { query })).loan
    for (const l of loan.value.lines) choices[l.id] = choices[l.id] ?? reset(l)
  }

  // I6: a line of the open loan in the other mode says so; a scan that opens another loan names it.
  function wrongMode(typed: string): string | null {
    const other = loan.value?.lines.find(l => !l.withLineId && matches(l, typed) && l.state === (mode.value === 'out' ? 'out' : 'promised'))
    const said = other ? t(mode.value === 'out' ? 'inventory.desk.already-out' : 'inventory.desk.not-out-yet') : null
    if (said) toast.add({ title: said, color: 'warning' })
    return said
  }

  // A tag or label on the open loan ticks its line; anything else opens the loan it belongs to.
  // The answer says what happened, for the camera to show under its picture.
  async function scan(): Promise<{ ok: boolean, said: string } | null> {
    const typed = code.value.trim()
    if (!typed) return null
    refusal.value = null
    const line = waiting.value.find(l => matches(l, typed))
    try {
      const other = line ? null : wrongMode(typed)
      if (line) choices[line.id]!.on = true
      if (!line && !other) await open(typed)
      code.value = ''
      return other ? { ok: false, said: other } : { ok: true, said: t('inventory.desk.scanned', { what: line?.tag ?? loan.value?.borrower ?? typed }) }
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return { ok: false, said: refusal.value.reason }
    }
  }
  async function open(typed: string) {
    const before = loan.value?.id
    collector.value = undefined
    await load((await $api<{ loanId: string }>('/api/inventory/desk/scan', { query: { code: typed } })).loanId)
    const opening = openingFor(loan.value!, typed)
    mode.value = opening.mode ?? mode.value
    if (opening.tick) choices[opening.tick]!.on = true
    if (before && loan.value && loan.value.id !== before) toast.add({ title: t('inventory.desk.opened', { borrower: loan.value.borrower }) })
  }
  watch(collector, () => { if (loan.value) void load(loan.value.id) })

  async function send() {
    if (!loan.value || !ticked.value.length) return
    refusal.value = null
    busy.value = true
    const id = loan.value.id
    try {
      const body = mode.value === 'out'
        ? { lines: ticked.value.map(l => ({ lineId: l.id, condition: choices[l.id]!.condition })), collectorAccountId: collector.value ?? null, overrideReason: overrideReason.value ?? null }
        : { lines: ticked.value.map(l => ({ lineId: l.id, ...choices[l.id]!, on: undefined, fault: choices[l.id]!.fault || null })) }
      await $api(`/api/inventory/desk/loans/${id}/${mode.value === 'out' ? 'check-out' : 'return'}`, { method: 'POST', body })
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
