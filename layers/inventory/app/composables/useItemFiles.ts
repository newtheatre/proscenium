// An item's photos and documents (INV-10): uploading the chosen files of one kind and removing one,
// each refusal kept, worded, for the screen to show.
import type { ItemFile, ItemFileKind } from '../../shared/item-files'

export function useItemFiles(itemId: () => string, changed: () => void) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const base = () => `/api/inventory/items/${encodeURIComponent(itemId())}/files`
  const notAdded = (name: string, reason: string) => t('inventory.item-files.not-added', { name, reason })
  const photos = useFileUploads(() => `${base()}?kind=photo`, notAdded)
  const documents = useFileUploads(() => `${base()}?kind=document`, notAdded)
  const uploads: Record<ItemFileKind, ReturnType<typeof useFileUploads>> = { photo: photos, document: documents }
  const problem = computed(() => photos.problem.value || documents.problem.value)

  async function add(kind: ItemFileKind, event: Event) {
    if (await uploads[kind].upload(event)) changed()
  }
  async function remove(kind: ItemFileKind, file: ItemFile) {
    uploads[kind].problem.value = ''
    try {
      await $api(`${base()}/${file.id}`, { method: 'DELETE', body: {} })
    }
    catch (e) {
      uploads[kind].problem.value = toRefusal(e).reason
    }
    changed()
  }
  const nameOf = (f: ItemFile) => f.name ?? t('inventory.item-files.file')
  const stateWord = (f: ItemFile) => f.state === 'pending' ? t('inventory.item-files.checking') : f.state === 'rejected' ? t('inventory.item-files.refused') : null
  return { photos, documents, problem, add, remove, nameOf, stateWord }
}

/** S3: the photos chosen on the add form, sent in order to each item it made; answers how many failed. */
export function useNewItemPhotos() {
  const { $api } = useNuxtApp()
  return async (itemIds: string[], photos: File[]): Promise<number> => {
    let failed = 0
    for (const id of itemIds) {
      for (const file of photos) {
        try {
          await $api(`/api/inventory/items/${encodeURIComponent(id)}/files`, { method: 'POST', query: { kind: 'photo', name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
        }
        catch {
          failed++
        }
      }
    }
    return failed
  }
}
