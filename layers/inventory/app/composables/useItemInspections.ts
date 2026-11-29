// The item page's Inspections tab: what is due and each result, recording or correcting one (N9),
// retrying as an override when the inspector lacks the kind's needs (N5), excusing (N3), and adding a
// certificate to a result that lacks one.
import type { Certificate, ExcuseReason, InspectionRow } from '../../shared/inspections'
import type { ItemPage } from '../../shared/items'
import type { ResultDraft } from './useInspectionRecord'

interface Recording { kindId: string, kind: string, contractorAllowed: boolean, certificate: Certificate, supersedesId: string | null }

export function useItemInspections(page: Ref<ItemPage | null | undefined>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { day } = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const { refusal, busy, save, upload } = useInspectionRecord()
  const attaching = ref<{ inspectionId: string, kind: string } | null>(null)
  const recording = ref<Recording | null>(null)
  const excusing = ref<{ kindId: string, kind: string } | null>(null)
  const lastDraft = ref<{ draft: ResultDraft, certificate: File | null } | null>(null)
  const itemId = computed(() => page.value?.item.id ?? '')
  const notMet = computed(() => refusal.value?.code === 'inventory.requirement.not-met' && !!lastDraft.value)

  const dueFor = (kindId: string) => page.value?.item.dues.find(d => d.kindId === kindId)
  function startRecord(kindId: string) {
    const d = dueFor(kindId)
    if (d) recording.value = { kindId, kind: d.kind, contractorAllowed: d.contractorAllowed, certificate: d.certificate, supersedesId: null }
  }
  function startCorrect(row: InspectionRow) {
    const d = dueFor(row.kindId)
    recording.value = { kindId: row.kindId, kind: row.kind, contractorAllowed: d?.contractorAllowed ?? true, certificate: d?.certificate ?? 'optional', supersedesId: row.id }
  }
  async function record(draft: ResultDraft, certificate: File | null = null) {
    lastDraft.value = { draft, certificate }
    recording.value = null
    if (await save(itemId.value, draft, certificate)) lastDraft.value = null
    await refresh()
  }
  const overrideAndRecord = () => lastDraft.value && record({ ...lastDraft.value.draft, override: true }, lastDraft.value.certificate)

  const wantsCertificate = (row: InspectionRow) => !row.certificate && !row.superseded && (dueFor(row.kindId)?.certificate ?? 'none') !== 'none'
  async function attach(file: File | null) {
    const to = attaching.value
    if (!to || !file) return
    refusal.value = null
    try {
      await upload(to.inspectionId, file)
      toast.add({ title: t('inventory.inspection.certificate-added'), color: 'success' })
      attaching.value = null
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
    await refresh()
  }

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

  return { refusal, busy, recording, excusing, attaching, notMet, results, startRecord, startCorrect, record, overrideAndRecord, setApplies, wantsCertificate, attach }
}
