// The item page's Inspections tab: what is due and each result, recording or correcting one (N9),
// retrying as an override when the inspector lacks the kind's needs (N5), and excusing (N3).
import type { ExcuseReason, InspectionRow } from '../../shared/inspections'
import type { ItemPage } from '../../shared/items'
import type { ResultDraft } from './useInspectionRecord'

interface Recording { kindId: string, kind: string, contractorAllowed: boolean, supersedesId: string | null }

export function useItemInspections(page: Ref<ItemPage | null | undefined>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { day } = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const { refusal, busy, save } = useInspectionRecord()
  const recording = ref<Recording | null>(null)
  const excusing = ref<{ kindId: string, kind: string } | null>(null)
  const lastDraft = ref<ResultDraft | null>(null)
  const itemId = computed(() => page.value?.item.id ?? '')
  const notMet = computed(() => refusal.value?.code === 'inventory.requirement.not-met' && !!lastDraft.value)

  const dueFor = (kindId: string) => page.value?.item.dues.find(d => d.kindId === kindId)
  function startRecord(kindId: string) {
    const d = dueFor(kindId)
    if (d) recording.value = { kindId, kind: d.kind, contractorAllowed: d.contractorAllowed, supersedesId: null }
  }
  function startCorrect(row: InspectionRow) {
    recording.value = { kindId: row.kindId, kind: row.kind, contractorAllowed: dueFor(row.kindId)?.contractorAllowed ?? true, supersedesId: row.id }
  }
  async function record(draft: ResultDraft) {
    lastDraft.value = draft
    recording.value = null
    if (await save(itemId.value, draft)) lastDraft.value = null
    await refresh()
  }
  const overrideAndRecord = () => lastDraft.value && record({ ...lastDraft.value, override: true })

  async function setApplies(kindId: string, applies: boolean, reason: ExcuseReason | null = null) {
    refusal.value = null
    try {
      await $api(`/api/inventory/items/${itemId.value}/dues`, { method: 'POST', body: { kindId, applies, reason } })
      toast.add({ title: t(applies ? 'inventory.inspection.applies-again' : 'inventory.inspection.excused'), color: 'success' })
      excusing.value = null
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    await refresh()
  }

  const results = computed(() => (page.value?.inspections ?? []).map(r => ({
    ...r,
    name: `${r.kind} · ${t(`inventory.inspection.result.${r.result}`)}`,
    description: [day(r.doneOn), r.readings, r.contractor, r.nextDueOn ? t('inventory.item.due-on', { date: day(r.nextDueOn) }) : null].filter(Boolean).join(' · '),
  })))

  return { refusal, busy, recording, excusing, notMet, results, startRecord, startCorrect, record, overrideAndRecord, setApplies }
}
