// A Governance dialogue's form: the write, the form it reports field errors to, a fresh start each
// time it opens, and a toast and close once saved. Call it in setup, beside a UForm ref="formEl".
import type { Ref } from 'vue'

export function useGovernanceDialog(open: Ref<boolean>, reset: () => void) {
  const { t } = useT()
  const toast = useToast()
  const { act, refusal, busy } = useGovernanceAct()
  const formEl = useFormRef('formEl')
  watch(open, (now) => {
    if (!now) return
    reset()
    refusal.value = null
  })
  /** Says it is done and closes the dialogue. */
  function finish(title: string) {
    toast.add({ title, color: 'success' })
    open.value = false
  }
  return { t, act, refusal, busy, formEl, finish }
}
