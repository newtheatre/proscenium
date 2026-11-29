// A production's works for the console (C3, FE-10): the list and every change to it, each change
// read back at once. A refused change is shown as a toast; the forms show their own.
import type { ExhibitionSettings, Work, WorkFields, WorksView, WorkState } from '../../shared/works'

export async function useFestivalWorks(productionId: string) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const base = `/api/festival/productions/${encodeURIComponent(productionId)}`
  const { data, status, error, refresh } = await useAPI<WorksView>(`${base}/works`, { key: `festival:works:${productionId}` })
  const busy = ref(false)

  async function run(fn: () => Promise<unknown>, done?: string): Promise<boolean> {
    busy.value = true
    try {
      await fn()
      await refresh()
      if (done) toast.add({ title: done })
      return true
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
      await refresh()
      return false
    }
    finally {
      busy.value = false
    }
  }

  const work = (id: string) => `/api/festival/works/${encodeURIComponent(id)}`
  const add = (fields: WorkFields, key: string) => $api<{ workId: string }>(`${base}/works`, { method: 'POST', body: fields, headers: { 'idempotency-key': key } })
  const update = (id: string, fields: Partial<WorkFields>, key: string) => $api(work(id), { method: 'PATCH', body: fields, headers: { 'idempotency-key': key } })
  const move = (w: Work, to: WorkState) => run(() => $api(`${work(w.id)}/state`, { method: 'POST', body: { to } }), t(`festival.works.moved.${to}`, { title: w.title }))
  const remove = (w: Work) => run(() => $api(work(w.id), { method: 'DELETE' }), t('festival.works.deleted', { title: w.title }))
  const saveExhibition = (s: ExhibitionSettings, key: string) => $api(`${base}/exhibition`, { method: 'PUT', body: s, headers: { 'idempotency-key': key } })

  /** Moves a work to a place in the list and saves the whole order. */
  function reorder(from: number, to: number) {
    const works = [...(data.value?.works ?? [])]
    const [moved] = works.splice(from, 1)
    if (!moved) return
    works.splice(to, 0, moved)
    if (data.value) data.value = { ...data.value, works }
    void run(() => $api(`${base}/works/order`, { method: 'PUT', body: { ids: works.map(w => w.id) } }))
  }

  /** An image uploaded for a work, described, then put to use once it is ready. */
  async function image(w: Work, file: File, altText: string): Promise<boolean> {
    return run(async () => {
      const { id } = await $api<{ id: string }>('/api/core/files', { method: 'POST', query: { slot: 'festival.work-image', owner: w.id, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' } })
      await $api(`/api/core/files/${id}`, { method: 'PATCH', body: { altText } })
      await waitReady(id)
      await $api(`${work(w.id)}/image`, { method: 'PUT', body: { fileId: id } })
    }, t('festival.works.image-used', { title: w.title }))
  }

  const ATTEMPTS = 20 // not-policy: how many times to look at a file being checked
  async function waitReady(id: string) {
    for (let i = 0; i < ATTEMPTS; i++) {
      const file = await $api<{ state: string }>(`/api/core/files/${id}`)
      if (file.state === 'ready') return
      if (file.state !== 'pending') throw new Error(t('festival.works.image-refused'))
      await new Promise(resolve => setTimeout(resolve, 1500)) // not-policy: how soon to look again
    }
    throw new Error(t('festival.works.image-slow'))
  }

  const removeImage = (w: Work) => run(() => $api(`${work(w.id)}/image`, { method: 'DELETE' }), t('festival.works.image-removed', { title: w.title }))

  return { data, status, error, refresh, busy, add, update, move, remove, reorder, saveExhibition, image, removeImage }
}
