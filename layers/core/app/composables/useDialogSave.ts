// A dialog's form: a fresh refusal and idempotency key each time it opens, and a save that closes it
// or shows the refusal on the form's fields. The form element's template ref is `formEl`.
export function useDialogSave(open: Ref<boolean>, reset: () => void) {
  const { toRefusal, fieldErrors } = useRefusal()
  const formEl = useFormRef('formEl')
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  let key = ''
  watch(open, (now) => {
    if (!now) return
    refusal.value = null
    key = crypto.randomUUID()
    reset()
  })
  async function submit(send: (idempotency: string) => Promise<unknown>): Promise<void> {
    refusal.value = null
    try {
      await send(key)
      open.value = false
    }
    catch (e) {
      refusal.value = toRefusal(e)
      formEl.value?.setErrors(fieldErrors(refusal.value))
    }
  }
  return { formEl, refusal, submit }
}
