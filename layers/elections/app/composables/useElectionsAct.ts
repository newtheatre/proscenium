// A write from an Elections screen. `$api` adds the Idempotency-Key the routes need; the refusal is
// kept in the specification's words and its field problems go to the form, if one is given.
import type { ElectionsRefusal } from './useElectionWords'

interface Fields { setErrors: (errors: { name: string, message: string }[]) => void }

export function useElectionsAct() {
  const { $api } = useNuxtApp()
  const { refusalOf } = useElectionWords()
  const refusal = ref<ElectionsRefusal | null>(null)

  /** The route's answer, or null once refused. */
  async function send<T = { ok: true }>(path: string, body: object = {}, options: { method?: 'POST' | 'PATCH' | 'DELETE', form?: Fields | null } = {}): Promise<T | null> {
    refusal.value = null
    try {
      return await $api<T>(path, { method: options.method ?? 'POST', body })
    }
    catch (error) {
      refusal.value = refusalOf(error)
      options.form?.setErrors(fieldErrors(refusal.value))
      return null
    }
  }
  return { send, refusal }
}
