// An inspection session (INV-29): one kind over many items. A scan finds the item; Pass or Fail with
// its readings saves it and clears the way for the next. A contractor's firm and certificate are given once.
import type { RecordResult, SessionItem } from '../../shared/inspections'
import type { RESULTS } from '../../shared/states'

export interface SessionDone { itemId: string, tag: string, name: string, result: typeof RESULTS[number], answer: RecordResult }

export function useInspectionSession(kindId: Ref<string>, today: Ref<string | undefined>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { refusal, busy, save } = useInspectionRecord()
  const code = ref('')
  const contractor = ref('')
  const certificate = ref<File | null>(null)
  const current = ref<SessionItem | null>(null)
  const readings = ref('')
  const fault = ref('')
  const override = ref(false)
  const done = ref<SessionDone[]>([])
  const unmet = computed(() => !contractor.value.trim() ? (current.value?.needs ?? []).filter(n => !n.met) : [])

  async function scan() {
    const typed = code.value.trim()
    if (!typed) return
    refusal.value = null
    try {
      current.value = await $api<SessionItem>('/api/inventory/inspections/scan', { query: { code: typed, kind: kindId.value } })
      readings.value = ''
      fault.value = ''
      override.value = false
      code.value = ''
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  async function record(result: typeof RESULTS[number]) {
    const item = current.value
    if (!item || !today.value) return
    const answer = await save(item.itemId, {
      kindId: kindId.value, doneOn: today.value, result, readings: readings.value, contractor: contractor.value,
      fault: result === 'fail' ? fault.value : null, override: override.value,
    }, certificate.value)
    if (!answer) return
    done.value.unshift({ itemId: item.itemId, tag: item.tag, name: item.name, result, answer })
    current.value = null
  }

  return { code, contractor, certificate, current, readings, fault, override, done, unmet, refusal, busy, scan, record }
}
