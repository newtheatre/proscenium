// One programme import on the console (C-63): its view, mapped again, applied and undone. While a
// job is working through it the view is read again every few seconds, so the count moves on.
import { useIntervalFn } from '@vueuse/core'
import type { ImportMapping, ImportState, ImportView } from '../../shared/programme-import'

const WORKING: ImportState[] = ['applying', 'undoing']
const EVERY = 3000 // not-policy: how often a working import is read again, in milliseconds

export async function useProgrammeImport(id: Ref<string>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const { data, status, error, refresh } = await useAPI<ImportView>(() => `/api/core/imports/${id.value}`, { key: `core:import:${id.value}` })
  const working = computed(() => !!data.value && WORKING.includes(data.value.state))
  const { pause, resume } = useIntervalFn(() => { void refresh() }, EVERY, { immediate: false })
  watch(working, now => (now ? resume() : pause()), { immediate: true })

  async function send(path: string, method: 'PUT' | 'POST', body: object): Promise<boolean> {
    refusal.value = null
    try {
      data.value = await $api<ImportView>(`/api/core/imports/${id.value}${path}` as string, { method, body })
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      await refresh()
      return false
    }
  }
  const map = (mapping: ImportMapping) => send('/mapping', 'PUT', mapping)
  const apply = (confirmNone = false) => send('/apply', 'POST', { new: data.value!.summary.new, updated: data.value!.summary.updated, confirmNone })
  const undo = () => send('/undo', 'POST', {})
  return { data, status, error, refresh, refusal, working, map, apply, undo }
}
