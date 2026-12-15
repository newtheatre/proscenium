// A claim dialogue's form: blank each time it opens, posted with one idempotency key a try, a refusal
// shown on the form, and today's local date for its day fields.
export function useClaimForm<T extends object>(open: Ref<boolean>, blank: (today: string) => T) {
  const { toLocal } = useDates()
  const formEl = useFormRef('formEl')
  const { refusal, fresh, post } = useDeclarationPost(formEl)
  const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
  const form = reactive(blank(today())) as T
  watch(open, (now) => {
    if (!now) return
    Object.assign(form, blank(today()))
    fresh()
  })
  return { formEl, refusal, post, form, today }
}
