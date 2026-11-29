// A dialogue that saves once each time it opens: the form reset, the refusal cleared and a fresh
// idempotency key on opening, and a refusal shown on the form's fields. `today` is the local date.
import type { Ref } from 'vue'
import type { RefusalView } from '../utils/refusal'
import type { FormHandle } from './useFormRef'

export function useRecordDialog(open: Ref<boolean>, formEl: Readonly<Ref<FormHandle | null>>, reset: () => void) {
  const { toLocal } = useDates()
  const refusal = ref<RefusalView | null>(null)
  let key = ''
  watch(open, (now) => {
    if (!now) return
    reset()
    refusal.value = null
    key = crypto.randomUUID()
  })

  /** Runs the save with this opening's key, and closes the dialogue when it succeeds. */
  async function attempt(run: (idempotencyKey: string) => Promise<unknown>): Promise<boolean> {
    refusal.value = null
    try {
      await run(key)
      open.value = false
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      formEl.value?.setErrors(fieldErrors(refusal.value))
      return false
    }
  }

  return { refusal, attempt, today: () => toLocal(Date.now()).slice(0, 10) } // not-policy: the date part of a local date and time
}
