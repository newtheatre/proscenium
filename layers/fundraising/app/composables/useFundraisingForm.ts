// What Fundraising's form dialogs set up: text, the API, refusals, toasts, the form and today's date.
export function useFundraisingForm() {
  const { toLocal } = useDates()
  const { toRefusal, fieldErrors } = useRefusal()
  return {
    t: useT().t,
    $api: useNuxtApp().$api,
    toRefusal,
    fieldErrors,
    toast: useToast(),
    formEl: useFormRef('formEl'),
    today: () => toLocal(Date.now()).slice(0, 10), // not-policy: the date part of a local date and time
  }
}
