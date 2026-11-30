// An image uploaded into a slot, described for people who cannot see it, and waited for until the
// file check has passed, so it can be put to use (a collection's image, festival works, the festival map).
export function useDescribedUpload() {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const ATTEMPTS = 20 // not-policy: how many times to look at a file being checked

  async function waitReady(id: string) {
    for (let i = 0; i < ATTEMPTS; i++) {
      const file = await $api<{ state: string }>(`/api/core/files/${id}`)
      if (file.state === 'ready') return
      if (file.state !== 'pending') throw new Error(t('core.files.image-refused'))
      await new Promise(resolve => setTimeout(resolve, 1500)) // not-policy: how soon to look again
    }
    throw new Error(t('core.files.image-slow'))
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
