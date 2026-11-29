// One change to a licence's fees or materials from a row menu: sent, then a toast saying it worked or why not.
export function useLicenceChange(done: () => void) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  return async function change(path: string, method: 'PATCH' | 'DELETE', body: object | undefined, message: string) {
    try {
      await $api(path, { method, body })
      toast.add({ title: message, color: 'success' })
      done()
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
  }
}
