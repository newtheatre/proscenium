// Recording a result (N2 to N9) from the item page or a session: one write, then a toast that says
// whether the item came back into service or, if not, what still holds it out (F4).
import type { RecordResult, StillOut } from '../../shared/inspections'
import type { RESULTS } from '../../shared/states'

export interface ResultDraft {
  kindId: string
  doneOn: string
  result: typeof RESULTS[number]
  readings?: string | null
  contractor?: string | null
  supersedesId?: string | null
  override?: boolean
  fault?: string | null
}

export function useInspectionRecord() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)

  const stillOutText = (s: StillOut) => s.reason === 'inspection' ? t('inventory.inspection.still-failed', { kind: s.kind }) : t(`inventory.inspection.still-${s.reason}`)
  function tell(draft: ResultDraft, answer: RecordResult) {
    if (answer.restored) return toast.add({ title: t('inventory.inspection.restored'), color: 'success' })
    if (answer.stillOut.length) return toast.add({ title: t('inventory.inspection.still-out'), description: answer.stillOut.map(stillOutText).join(' '), color: 'warning' })
    toast.add({ title: t(draft.result === 'fail' ? 'inventory.inspection.failed' : 'inventory.inspection.passed'), color: draft.result === 'fail' ? 'warning' : 'success' })
  }

  async function save(itemId: string, draft: ResultDraft): Promise<RecordResult | null> {
    refusal.value = null
    busy.value = true
    try {
      const answer = await $api<RecordResult>(`/api/inventory/items/${itemId}/inspections`, { method: 'POST', body: draft })
      tell(draft, answer)
      return answer
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return null
    }
    finally {
      busy.value = false
    }
  }

  return { refusal, busy, save }
}
