// The call editor (screen P2): a new call from the schedule's usual start, length and place, or one
// already made. Saving reports the warnings (W1 to W7) and never stops on them; publish, delete and cancel.
import type { SeenCall } from '../../server/schedule-view'
import type { Schedule } from '../../server/schedules'
import type { CallAnswer } from '../../shared/calls'
import type { CallWarning } from '../../shared/warnings'
import { blankCallForm, callBodyOf, callFormOf, newCallForm } from '../utils/callForm'

interface Options {
  productionId: () => string
  call: () => SeenCall | null
  day: () => string
  schedule: () => Schedule | null
  kinds: () => { id: string, label: string }[]
  saved: () => Promise<unknown>
}
type Refusal = ReturnType<ReturnType<typeof useRefusal>['toRefusal']>

export function useCallEditor(o: Options) {
  const { t } = useT()
  const dates = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const form = reactive(blankCallForm())
  const refusal = ref<Refusal | null>(null)
  const warnings = ref<CallWarning[]>([])
  const confirming = ref(false)
  const busy = ref(false)

  function reset() {
    const c = o.call()
    Object.assign(form, c ? callFormOf(c, dates.toLocal) : newCallForm(o.schedule(), o.kinds()[0]?.id ?? '', o.day()))
    refusal.value = null
    warnings.value = []
    confirming.value = false
  }

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    refusal.value = null
    busy.value = true
    try {
      await action()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      confirming.value = refusal.value?.code === 'rehearsals.confirm-removal'
      return false
    }
    finally { busy.value = false }
  }

  /** Saves, returning the call's id; the warnings stay in view. */
  async function save(confirmRemoval = false): Promise<string | null> {
    const c = o.call()
    const body = callBodyOf(form, c, dates.zone.value, confirmRemoval)
    let answer: CallAnswer | null = null
    const sent = await run(async () => {
      answer = c
        ? await $api<CallAnswer>(`/api/rehearsals/calls/${encodeURIComponent(c.id)}`, { method: 'PATCH', body })
        : await $api<CallAnswer>('/api/rehearsals/calls', { method: 'POST', body: { productionId: o.productionId(), ...body } })
    })
    if (!sent || !answer) return null
    const { callId, warnings: found } = answer as CallAnswer
    warnings.value = found
    toast.add({ title: found.length ? t('rehearsals.planner.saved-warnings', { count: found.length }) : t('rehearsals.planner.saved'), color: found.length ? 'warning' : 'success' })
    await o.saved()
    return callId
  }

  async function act(path: string, method: 'POST' | 'DELETE', done: string, payload?: object): Promise<boolean> {
    const c = o.call()
    if (!c || !await run(() => $api(`/api/rehearsals/calls/${encodeURIComponent(c.id)}${path}`, { method, body: payload }))) return false
    toast.add({ title: t(done), color: 'success' })
    await o.saved()
    return true
  }
  const publish = () => act('/publish', 'POST', 'rehearsals.planner.published', {})
  const remove = () => act('', 'DELETE', 'rehearsals.planner.deleted')
  const cancel = (note: string) => act('/cancel', 'POST', 'rehearsals.planner.cancelled', { note })

  return { form, refusal, warnings, confirming, busy, reset, save, publish, remove, cancel }
}
