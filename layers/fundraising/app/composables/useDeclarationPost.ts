// Sending a declaration form (the donor's Add Gift Aid form and the staff dialogues): one idempotency
// key a try, a refusal shown on the form with its fields marked, and a toast once it is done.
export function useDeclarationPost(formEl: ReturnType<typeof useFormRef>) {
  const { $api } = useNuxtApp()
  const { toRefusal, fieldErrors } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  let key = crypto.randomUUID()

  function fresh() {
    refusal.value = null
    key = crypto.randomUUID()
  }

  async function post<T>(path: string, body: Record<string, unknown> | undefined, done: string): Promise<T | null> {
    refusal.value = null
    try {
      const result = await $api<T>(path, { method: 'POST', body, headers: { 'idempotency-key': key } })
      toast.add({ title: done, color: 'success' })
      return result
    }
    catch (e) {
      refusal.value = toRefusal(e)
      formEl.value?.setErrors(fieldErrors(refusal.value))
      return null
    }
    finally {
      key = crypto.randomUUID()
    }
  }

  return { refusal, fresh, post }
}
