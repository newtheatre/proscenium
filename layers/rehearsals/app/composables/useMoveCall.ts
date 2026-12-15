// P1: a call dragged to another day keeps its clock times, room or place, lineup and own times; it is
// saved like any change, so Spaces is asked again and warnings are counted. Undo moves it back.
import type { SeenCall } from '../../server/schedule-view'
import type { CallAnswer } from '../../shared/calls'
import { callBodyOf, callFormOf } from '../utils/callForm'

export function useMoveCall(o: { calls: () => SeenCall[], moved: () => Promise<unknown> }) {
  const { t } = useT()
  const dates = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const toast = useToast()

  async function moveTo(callId: string, day: string): Promise<{ from: string, warnings: number } | null> {
    const c = o.calls().find(x => x.id === callId)
    if (!c) return null
    const form = callFormOf(c, dates.toLocal)
    const body = callBodyOf({ ...form, day }, c, dates.zone.value, false)
    const answer = await $api<CallAnswer>(`/api/rehearsals/calls/${encodeURIComponent(callId)}`, { method: 'PATCH', body })
    await o.moved()
    return { from: form.day, warnings: answer.warnings.length }
  }

  async function move({ id, day }: { id: string, day: string }) {
    try {
      const done = await moveTo(id, day)
      if (!done) return
      const { from, warnings } = done
      const message = t(warnings ? 'rehearsals.planner.moved-warnings' : 'rehearsals.planner.moved', { day: dates.dayNamed(day), count: warnings })
      offer(message, () => moveTo(id, from))
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: t('rehearsals.planner.not-moved'), description: refusal.reason, color: 'error' })
    }
  }
  return { move }
}
