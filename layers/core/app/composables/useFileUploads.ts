// Files chosen in a file input, uploaded one at a time to a module's own route. A file refused does not
// stop the others; the last refusal is kept, worded by the caller, for the screen to show.
export function useFileUploads(url: () => string, notAdded: (name: string, reason: string) => string) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const busy = ref(false)
  const problem = ref('')

  /** Uploads what was chosen; false when nothing was. */
  async function upload(event: Event): Promise<boolean> {
    const target = event.target as HTMLInputElement
    const chosen = [...(target.files ?? [])]
    target.value = ''
    if (!chosen.length) return false
    problem.value = ''
    busy.value = true
    try {
      for (const file of chosen) {
        try {
          await $api(url(), { method: 'POST', query: { name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
        }
        catch (e) {
          problem.value = notAdded(file.name, toRefusal(e).reason)
        }
      }
    }
    finally {
      busy.value = false
    }
    return true
  }
  return { busy, problem, upload }
}
