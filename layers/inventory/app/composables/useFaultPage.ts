// One fault (S8, INV-37) in words, and what a lead does with it: repair, write off, reopen, or say
// whether it is unsafe. Each answer says whether the item came back or what still holds it (F4).
import type { CloseInput, CloseResult, FaultPage } from '../../shared/faults'
import type { StillOut } from '../../shared/inspections'

export type Closing = CloseInput

const TONE = { 'open': 'danger', 'repaired': 'success', 'written-off': 'neutral' } as const

export function useFaultPage(page: Ref<FaultPage | null | undefined>, refresh: () => Promise<void>) {
  const { t } = useT()
  const { day, dateTime } = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)

  const status = computed(() => page.value ? { label: t(`inventory.fault-states.${page.value.fault.state}`), tone: TONE[page.value.fault.state] } : undefined)
  const summary = computed(() => {
    const f = page.value?.fault
    if (!f) return []
    return [
      { label: t('inventory.fault.item'), value: `${f.tag} · ${f.name}`, to: `/console/inventory/items/${f.itemId}` },
      { label: t('inventory.item.department'), value: f.department },
      { label: t('inventory.fault.safety'), value: t(f.unsafe ? 'inventory.fault.out-of-service' : 'inventory.fault.usable') },
      { label: t('inventory.fault.reported-by'), value: [f.reporter ?? t('inventory.fault.someone'), dateTime(f.reportedAt)].join(', ') },
      { label: t('inventory.fault.source'), value: f.production ? t('inventory.fault-sources.show-report-of', { production: f.production }) : t(`inventory.fault-sources.${f.source}`) },
      ...f.closedAt ? [{ label: t('inventory.fault.closed-by'), value: [f.closer ?? t('inventory.fault.someone'), day(f.closedAt)].join(', ') }] : [],
    ]
  })

  const stillOutText = (s: StillOut) => s.reason === 'inspection' ? t('inventory.inspection.still-failed', { kind: s.kind }) : t(`inventory.inspection.still-${s.reason}`)
  function tell(answer: CloseResult | null, done: string) {
    if (answer?.restored) return toast.add({ title: t('inventory.fault.restored'), color: 'success' })
    if (answer?.stillOut.length) return toast.add({ title: t('inventory.fault.still-out'), description: answer.stillOut.map(stillOutText).join(' '), color: 'warning' })
    toast.add({ title: done, color: 'success' })
  }

  async function act(path: string, body: object, done: string): Promise<boolean> {
    refusal.value = null
    busy.value = true
    try {
      tell(await $api<CloseResult | null>(`/api/inventory/faults/${page.value!.fault.id}/${path}`, { method: 'POST', body }), done)
      await refresh()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      busy.value = false
    }
  }

  const close = (c: Closing) => act('close', c, t(c.outcome === 'repaired' ? 'inventory.fault.repaired' : 'inventory.fault.written-off'))
  const reopen = () => act('reopen', {}, t('inventory.fault.reopened'))
  const setUnsafe = (unsafe: boolean) => act('unsafe', { unsafe }, t(unsafe ? 'inventory.fault.now-unsafe' : 'inventory.fault.now-usable'))

  return { status, summary, refusal, busy, close, reopen, setUnsafe }
}
