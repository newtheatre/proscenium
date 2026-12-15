// The rehearsal report after the call (P7; rules R1 to R3): read when the panel opens, saved as a whole
// while a draft, sent once; after sending, the summary and notes stand and new notes go out as additions.
import type { ReportAnswer, ReportInput } from '../../shared/reports'

type NoteDraft = ReportInput['notes'][number] & { fixed: boolean }

export function useRehearsalsReport(callId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const answer = ref<ReportAnswer | null>(null)
  const summary = ref('')
  const notes = ref<NoteDraft[]>([])
  const busy = ref(false)
  const sent = computed(() => answer.value?.report?.state === 'sent')
  const path = () => `/api/rehearsals/calls/${encodeURIComponent(callId())}/report`

  async function load() {
    answer.value = await $api<ReportAnswer>(path())
    const r = answer.value.report
    summary.value = r?.summary ?? ''
    notes.value = (r?.notes ?? []).map(n => ({ id: n.id, departmentTermId: n.departmentTermId, body: n.body, isAction: n.isAction, fixed: r?.state === 'sent' }))
  }
  const addNote = () => notes.value.push({ departmentTermId: answer.value?.departments[0]?.id ?? '', body: '', isAction: false, fixed: false })
  const removeNote = (i: number) => notes.value.splice(i, 1)

  async function run(action: () => Promise<unknown>, done: string) {
    busy.value = true
    try {
      await action()
      toast.add({ title: t(done), color: 'success' })
      await load()
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason || t('rehearsals.report.failed'), description: refusal.remedy, color: 'error' })
    }
    finally { busy.value = false }
  }
  const body = () => ({ summary: summary.value.trim() || null, notes: notes.value.filter(n => n.body.trim()).map(({ fixed: _fixed, ...n }) => n) })
  const save = () => run(() => $api(path(), { method: 'PUT', body: body() }), sent.value ? 'rehearsals.report.added' : 'rehearsals.report.saved')
  const send = () => run(async () => {
    await $api(path(), { method: 'PUT', body: body() })
    await $api(`${path()}/send`, { method: 'POST', body: {} })
  }, 'rehearsals.report.sent')
  return { answer, summary, notes, busy, sent, load, addNote, removeNote, save, send }
}
