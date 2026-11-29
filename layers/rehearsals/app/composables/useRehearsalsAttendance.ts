// Attendance after the call (P7; rules A3, A4): each mark is saved as it is chosen, and "Mark the rest
// present" marks everyone still unmarked; a refusal (outside the window, switched off) is a toast.
import type { ATTENDANCE } from '../../shared/states'
import type { SeenCall } from '../../server/schedule-view'

export type RehearsalsAttendance = typeof ATTENDANCE[number]

export function useRehearsalsAttendance(call: () => SeenCall, saved: () => unknown) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const busy = ref(false)

  async function send(marks: { accountId: string, attendance: RehearsalsAttendance }[]) {
    if (!marks.length) return
    busy.value = true
    try {
      await $api(`/api/rehearsals/calls/${encodeURIComponent(call().id)}/attendance`, { method: 'PUT', body: { marks } })
      await saved()
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason || t('rehearsals.attendance.failed'), description: refusal.remedy, color: 'error' })
    }
    finally { busy.value = false }
  }
  const mark = (accountId: string, attendance: RehearsalsAttendance) => send([{ accountId, attendance }])
  const restPresent = () => send(call().people.filter(p => !p.attendance).map(p => ({ accountId: p.accountId, attendance: 'present' as const })))
  return { busy, mark, restPresent }
}
