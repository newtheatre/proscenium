// A public image uploaded into a module's slot, described for people who cannot see it, and waited
// for until core's file check has passed, so the module can put it to use. A module may word the two failures.
export function useImageUpload(words: { refused: string, slow: string } = { refused: 'core.image-upload.refused', slow: 'core.image-upload.slow' }) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const ATTEMPTS = 20 // not-policy: how many times to look at a file being checked

  async function waitReady(id: string) {
    for (let i = 0; i < ATTEMPTS; i++) {
      const file = await $api<{ state: string }>(`/api/core/files/${id}`)
      if (file.state === 'ready') return
      if (file.state !== 'pending') throw new Error(t(words.refused))
      await new Promise(resolve => setTimeout(resolve, 1500)) // not-policy: how soon to look again
    }
    throw new Error(t(words.slow))
  }

  /** The new file's id once it is ready. */
  async function upload(slot: string, owner: string, file: File, altText: string): Promise<string> {
    const { id } = await $api<{ id: string }>('/api/core/files', { method: 'POST', query: { slot, owner, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
    await $api(`/api/core/files/${id}`, { method: 'PATCH', body: { altText } })
    await waitReady(id)
    return id
  }

  return { upload }
}
