// S12 and S13 (COM-06): the switches on My account's mailing lists. Each change is saved at once.
import type { MyAddressLine, MyListLine } from '../../shared/views'

export function useMyLists() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const busy = ref<string | null>(null)
  // The page's data is not deep, so a saved switch is kept here rather than written into it.
  const saved = ref<Record<string, boolean>>({})
  const isOn = (line: MyListLine) => saved.value[line.listId] ?? (line.state === 'subscribed' || line.state === 'pending')

  async function run(id: string, call: () => Promise<unknown>, done: string) {
    busy.value = id
    try {
      await call()
      toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
      return false
    }
    finally {
      busy.value = null
    }
  }
  async function toggle(line: MyListLine, on: boolean) {
    const ok = await run(line.listId, () => $api(`/api/communications/mine/${line.listId}`, { method: 'PUT', body: { on } }), t(on ? 'communications.mine.joined' : 'communications.mine.left', { list: line.name }))
    if (ok) saved.value = { ...saved.value, [line.listId]: on }
  }
  async function leaveAddress(line: MyAddressLine, after: () => void) {
    if (await run(line.subscriptionId, () => $api(`/api/communications/mine/addresses/${line.subscriptionId}/leave`, { method: 'POST', body: {} }), t('communications.mine.left', { list: line.name }))) after()
  }
  const describe = (line: MyListLine) => line.automatic
    ? [t('communications.mine.automatic'), line.description].filter(Boolean).join(' ')
    : (isOn(line) ? line.description : line.wording ?? line.description) ?? undefined
  return { busy, isOn, describe, toggle, leaveAddress }
}
