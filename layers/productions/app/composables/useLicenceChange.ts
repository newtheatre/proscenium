// One change to a licence's fees or materials from a row menu: sent, then a toast saying it worked, with
// Undo when `undo` is the PATCH body that puts it back, or why not.
interface Change { method: 'PATCH' | 'DELETE', body?: object, undo?: object }

export function useLicenceChange(done: () => void) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const toast = useToast()
  return async function change(path: string, { method, body, undo }: Change, message: string) {
    try {
      await $api(path, { method, body })
      offer(message, undo && (async () => {
        await $api(path, { method: 'PATCH', body: undo })
        done()
      }))
      done()
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
  }
}
