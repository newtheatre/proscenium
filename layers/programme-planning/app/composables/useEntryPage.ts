// Screen 6: one entry read, and its windows, needs, collections and people replaced as whole sets, each saying so.
import type { EntryDetail, NeedLevel, WindowKind } from '../../shared/entry'
import type { PersonRole } from '../../shared/plans'

export async function useEntryPage(id: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const answer = await useAPI<EntryDetail>(() => `/api/programme-planning/entries/${encodeURIComponent(id())}`, { key: `programme-planning:entry:${id()}` })
  const base = () => `/api/programme-planning/entries/${encodeURIComponent(id())}`

  async function put(path: string, body: object, done: string): Promise<boolean> {
    try {
      await $api(`${base()}/${path}` as string, { method: 'PUT', body })
      toast.add({ title: done, color: 'success' })
      await answer.refresh()
      return true
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
      return false
    }
  }

  type Window = { kind: WindowKind, startsAt: number, endsAt: number }
  const windowsNow = (): Window[] => (answer.data.value?.windows ?? []).map(({ kind, startsAt, endsAt }) => ({ kind, startsAt, endsAt }))
  const addWindow = (w: Window) => put('windows', { windows: [...windowsNow(), w] }, t('programme-planning.entry-page.window-added'))
  const removeWindow = (windowId: string) => put('windows', { windows: windowsNow().filter((_, i) => answer.data.value!.windows[i]!.id !== windowId) }, t('programme-planning.entry-page.window-removed'))
  const saveNeeds = (needs: { termId: string, level: NeedLevel }[]) => put('needs', { needs }, t('programme-planning.entry-page.needs-saved'))

  const saveCollections = (collectionIds: string[]) => put('collections', { collectionIds }, t('programme-planning.entry-page.collections-saved'))
  const savePeople = (people: { accountId: string, role: PersonRole, told: boolean }[], done: string) => put('people', { people }, done)

  return { ...answer, base, addWindow, removeWindow, saveNeeds, saveCollections, savePeople }
}
