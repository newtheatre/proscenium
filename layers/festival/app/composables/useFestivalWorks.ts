// A production's works for the console (C3, FE-10): the list and every change to it, each change
// read back at once. A refused change is shown as a toast; the forms show their own.
import { WORK_MOVES } from '../../shared/works'
import type { ExhibitionSettings, Work, WorkFields, WorksView, WorkState } from '../../shared/works'

export async function useFestivalWorks(productionId: string) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { upload } = useDescribedUpload()
  const base = `/api/festival/productions/${encodeURIComponent(productionId)}`
  const { data, status, error, refresh } = await useAPI<WorksView>(`${base}/works`, { key: `festival:works:${productionId}` })
  const busy = ref(false)

  const { offer } = useUndo()
  const { confirm } = useConfirm()

  async function run(fn: () => Promise<unknown>, done?: string, undo?: () => Promise<unknown>): Promise<boolean> {
    busy.value = true
    try {
      await fn()
      await refresh()
      if (done) offer(done, undo && (async () => {
        await undo()
        await refresh()
      }))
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
  const moveTo = (w: Work, to: WorkState) => $api(`${work(w.id)}/state`, { method: 'POST', body: { to } })
  /** Withdrawing and showing again undo each other; a first showing cannot go back to draft. */
  const move = (w: Work, to: WorkState) => run(() => moveTo(w, to), t(`festival.works.moved.${to}`, { title: w.title }), WORK_MOVES[to].includes(w.state) ? () => moveTo(w, w.state) : undefined)
  async function remove(w: Work) {
    if (!await confirm({ verb: t('festival.works.delete'), thing: t('festival.works.the-work', { title: w.title }), consequence: t('festival.works.delete-consequence'), button: t('festival.works.delete-button') })) return false
    return run(() => $api(work(w.id), { method: 'DELETE' }), t('festival.works.deleted', { title: w.title }))
  }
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
      const id = await upload('festival.work-image', w.id, file, altText)
      await $api(`${work(w.id)}/image`, { method: 'PUT', body: { fileId: id } })
    }, t('festival.works.image-used', { title: w.title }))
  }

  const removeImage = (w: Work) => run(() => $api(`${work(w.id)}/image`, { method: 'DELETE' }), t('festival.works.image-removed', { title: w.title }))

  return { data, status, error, refresh, busy, add, update, move, remove, reorder, saveExhibition, image, removeImage }
}
