import type { Ref } from 'vue'

// Receipts chosen in a claim item's dialog before the item exists: held with a preview each, then
// uploaded one by one once the item is saved. A file the platform refuses is named, not lost silently.
export interface ReceiptPhotos {
  files: Ref<{ file: File, preview: string | null }[]>
  busy: Ref<boolean>
  add: (chosen: File[]) => void
  remove: (index: number) => void
  clear: () => void
  upload: (url: string, notAdded: (name: string, reason: string) => string) => Promise<string[]>
}

const MAX = 5 // not-policy: the server's bound on one item's receipts

export function useReceiptPhotos(): ReceiptPhotos {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const files = ref<{ file: File, preview: string | null }[]>([])
  const busy = ref(false)
  const drop = (preview: string | null) => { if (preview) URL.revokeObjectURL(preview) }
  function add(chosen: File[]) {
    const room = Math.max(0, MAX - files.value.length)
    files.value = [...files.value, ...chosen.slice(0, room).map(file => ({ file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null }))]
  }
  function remove(index: number) {
    drop(files.value[index]?.preview ?? null)
    files.value = files.value.filter((_, i) => i !== index)
  }
  function clear() {
    for (const f of files.value) drop(f.preview)
    files.value = []
  }
  async function upload(url: string, notAdded: (name: string, reason: string) => string): Promise<string[]> {
    const problems: string[] = []
    busy.value = true
    try {
      for (const { file } of files.value) {
        try {
          await $api(url, { method: 'POST', query: { name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
        }
        catch (e) {
          problems.push(notAdded(file.name, toRefusal(e).reason))
        }
      }
    }
    finally {
      busy.value = false
    }
    return problems
  }
  onBeforeUnmount(clear)
  return { files, busy, add, remove, clear, upload }
}
