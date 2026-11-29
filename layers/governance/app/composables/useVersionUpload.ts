// A new version of a register document (D2): the file goes up to its slot, is looked at again until
// the check passes, then is filed as the document's next version.
import type { Ref } from 'vue'

interface Upload { id: string, state: 'pending' | 'ready' | 'rejected' | 'deleted', rejectedReason?: string | null }

const LOOK_AGAIN_MS = 1500 // not-policy: how soon to look at a file being checked
const TRIES = 40 // not-policy: about a minute of checking before giving up

export function useVersionUpload(documentId: Ref<string | null>) {
  const { $api } = useNuxtApp()
  const { t } = useT()

  async function ready(id: string): Promise<Upload> {
    for (let i = 0; i < TRIES; i++) {
      const upload = await $api<Upload>(`/api/core/files/${encodeURIComponent(id)}`)
      if (upload.state !== 'pending') return upload
      await new Promise(resolve => setTimeout(resolve, LOOK_AGAIN_MS))
    }
    throw new Error(t('governance.version-form.still-checking'))
  }

  /** Sends the file, waits for its check, and gives the id to file; a refused file throws its reason. */
  async function send(file: File): Promise<string> {
    const made = await $api<{ id: string }>('/api/core/files', {
      method: 'POST',
      query: { slot: 'governance.document-version', owner: documentId.value, name: file.name },
      body: file,
      headers: { 'content-type': file.type || 'application/octet-stream' },
    })
    const checked = await ready(made.id)
    if (checked.state !== 'ready') throw new Error(checked.rejectedReason || t('governance.version-form.refused'))
    return made.id
  }
  return { send }
}
