// My plan for one festival (PL-1, PL-2): kept on the account when signed in, on this device until
// then. A star changes at once and goes back if the server refuses it.
import { devicePlanKey } from '../../shared/plan'
import { LIMITS } from '../../shared/festival'
import type { TimetableEntry } from '../../shared/timetable'

function readDevice(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string').slice(0, LIMITS.planMax) : []
  }
  catch { return [] }
}

function writeDevice(key: string, ids: readonly string[]): void {
  try {
    if (ids.length) localStorage.setItem(key, JSON.stringify(ids))
    else localStorage.removeItem(key)
  }
  catch { /* storage refused: the plan lasts as long as the page */ }
}

/** `open`: the festival is announced, so its events may be starred (an archived one keeps its stars shown). */
export function useFestivalPlan(festivalId: MaybeRefOrGetter<string>, open: MaybeRefOrGetter<boolean>) {
  const { viewer } = useViewer()
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const key = computed(() => devicePlanKey(toValue(festivalId)))
  const ids = useState<string[]>(`festival:plan:${toValue(festivalId)}`, () => [])
  /** Signed in: a plan made on this device before, to offer keeping (PL-2). */
  const device = ref<string[]>([])
  const toldOnDevice = useState('festival:plan:told', () => false)
  const signedIn = computed(() => viewer.value.signedIn)

  async function load() {
    const here = readDevice(key.value)
    device.value = signedIn.value ? here : []
    ids.value = signedIn.value ? (await $api<{ performanceIds: string[] }>(`/api/festival/plan/${toValue(festivalId)}`)).performanceIds : here
  }
  onMounted(load)
  watch(signedIn, load)

  const fail = (e: unknown) => toast.add({ title: toRefusal(e).reason, color: 'error' })

  function onDevice(next: string[], added: boolean) {
    ids.value = next
    writeDevice(key.value, next)
    if (added && !toldOnDevice.value) {
      toldOnDevice.value = true
      toast.add({ title: t('festival.plan.on-device') })
    }
  }

  async function toggle(performanceId: string) {
    const starred = ids.value.includes(performanceId)
    const next = starred ? ids.value.filter(id => id !== performanceId) : [...ids.value, performanceId]
    if (!signedIn.value) return onDevice(next, !starred)
    ids.value = next
    try {
      await $api(`/api/festival/plan/${performanceId}`, { method: starred ? 'DELETE' : 'PUT', body: {} })
    }
    catch (e) {
      ids.value = starred ? [...ids.value, performanceId] : ids.value.filter(id => id !== performanceId)
      fail(e)
    }
  }

  /** PL-2: either answer clears the device copy; keeping adds it to the account's plan first. */
  async function answerDevice(keep: boolean) {
    if (keep) {
      try {
        await $api(`/api/festival/plan/${toValue(festivalId)}/keep-device`, { method: 'POST', body: { performanceIds: device.value } })
      }
      catch (e) { return fail(e) }
    }
    writeDevice(key.value, [])
    await load()
  }

  const has = (id: string) => ids.value.includes(id)
  /** PL-1: the star for an event, or null where none is offered; unstarring is always allowed. */
  const starOf = (e: TimetableEntry): boolean | null => has(e.id) ? true : toValue(open) && !e.cancelled && e.endsAt > Date.now() ? false : null

  return { ids, device, signedIn, toggle, answerDevice, has, starOf }
}
