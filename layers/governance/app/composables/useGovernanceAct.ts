// A write from a Governance screen: its refusal kept for the dialogue, its field errors handed to the
// form, and an Idempotency-Key of its own, since Governance's creating routes are idempotent.
import type { FetchOptions, ResponseType } from 'ofetch'

export function useGovernanceAct() {
  const { $api } = useNuxtApp()
  const { toRefusal, fieldErrors } = useRefusal()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const busy = ref(false)
  /** The route's answer once done; on a refusal, false, with the form (when given) showing its field errors. */
  async function act<T extends object = { ok: true }>(path: string, options: FetchOptions<ResponseType> & { method: string }, form?: { setErrors: (errors: { name: string, message: string }[]) => void } | null): Promise<T | false> {
    refusal.value = null
    busy.value = true
    try {
      return await $api<T>(path, { ...options, headers: { 'idempotency-key': crypto.randomUUID() } })
    }
    catch (e) {
      refusal.value = toRefusal(e)
      form?.setErrors(fieldErrors(refusal.value))
      return false
    }
    finally {
      busy.value = false
    }
  }
  return { act, refusal, busy }
}
