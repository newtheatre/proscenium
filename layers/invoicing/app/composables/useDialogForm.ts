// What a recording dialog shares: today's local date, the refusal shown in its form, and a send that
// puts a refusal's fields on the form.
export function useDialogForm(formEl: ReturnType<typeof useFormRef>) {
  const { toRefusal, fieldErrors } = useRefusal()
  const { toLocal } = useDates()
  const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  async function attempt(send: () => Promise<unknown>): Promise<boolean> {
    refusal.value = null
    try {
      await send()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      formEl.value?.setErrors(fieldErrors(refusal.value))
      return false
    }
  }
  return { today, refusal, attempt }
}
