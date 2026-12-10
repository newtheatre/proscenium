// Pins (UI-49): the rows a person keeps at the top of the console sidebar. They come with the
// console's menu; a change shows at once and saves after, and a failed save reloads the menu.
import { movedPin, rowAt, withPin, withoutPin } from '../../shared/navigation-pins'
import type { ShellNavigation } from './useNavigation'

export function useConsolePins() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const route = useRoute()
  const { data } = useNuxtData<ShellNavigation>('core:navigation:console')
  const pins = computed(() => data.value?.pins ?? [])
  const groups = computed(() => data.value?.groups ?? [])

  /** The sidebar row the page sits under, with its words, for the header's Pin button. */
  const here = computed(() => {
    const row = rowAt(groups.value, route.path)
    if (!row) return undefined
    return { id: row.id, label: t(row.area?.label ?? row.tabs[0]!.label), pinned: pins.value.includes(row.id) }
  })

  // Saves go one at a time, so a quick second change cannot land before the first.
  let saving: Promise<unknown> = Promise.resolve()
  async function save(next: string[]) {
    if (!data.value) return
    data.value = { ...data.value, pins: next }
    const put = saving.then(() => $api('/api/core/navigation/pins', { method: 'PUT', body: { pins: next } }))
    saving = put.catch(() => undefined)
    try {
      await put
    }
    catch (e) {
      toast.add({ title: t('core.console.pins.not-saved'), description: toRefusal(e).reason, color: 'error' })
      await refreshNuxtData('core:navigation:console')
    }
  }

  async function pin(id: string) {
    const next = withPin(pins.value, id, data.value?.pinLimit ?? 0)
    if (next) return save(next)
    toast.add({ title: t('core.console.pins.full', { limit: data.value?.pinLimit ?? 0 }), color: 'warning' })
  }
  const unpin = (id: string) => save(withoutPin(pins.value, id))
  const toggle = (id: string) => pins.value.includes(id) ? unpin(id) : pin(id)
  const move = (id: string, by: number) => save(movedPin(pins.value, id, by))

  return { pins, groups, here, toggle, unpin, move }
}
