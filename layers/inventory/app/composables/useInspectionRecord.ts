// Recording a result (N2 to N9) from the item page or a session: one write, the certificate added to
// it once it exists, then a toast that says whether the item came back or what still holds it out (F4).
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

const CERTIFICATE_SLOT = 'inventory.inspection-certificate'

export function useInspectionRecord() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)

  const stillOutText = (s: StillOut) => s.reason === 'inspection' ? t('inventory.inspection.still-failed', { kind: s.kind }) : t(`inventory.inspection.still-${s.reason}`)
  function tell(draft: ResultDraft, answer: RecordResult, unsent: boolean) {
    const late = unsent ? { description: t('inventory.inspection.certificate-failed'), color: 'warning' as const } : {}
    if (answer.restored) return toast.add({ title: t('inventory.inspection.restored'), color: 'success', ...late })
    if (answer.stillOut.length) return toast.add({ title: t('inventory.inspection.still-out'), description: answer.stillOut.map(stillOutText).join(' '), color: 'warning' })
    toast.add({ title: t(draft.result === 'fail' ? 'inventory.inspection.failed' : 'inventory.inspection.passed'), color: draft.result === 'fail' ? 'warning' : 'success', ...late })
  }

  const upload = (inspectionId: string, file: File) => $api('/api/core/files', {
    method: 'POST', query: { slot: CERTIFICATE_SLOT, owner: inspectionId, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' },
  })

  async function save(itemId: string, draft: ResultDraft, certificate: File | null = null): Promise<RecordResult | null> {
    refusal.value = null
    busy.value = true
    try {
      const answer = await $api<RecordResult>(`/api/inventory/items/${itemId}/inspections`, { method: 'POST', body: draft })
      const unsent = certificate ? await upload(answer.inspectionId, certificate).then(() => false, () => true) : false
      tell(draft, answer, unsent)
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

  return { refusal, busy, save, upload }
}
