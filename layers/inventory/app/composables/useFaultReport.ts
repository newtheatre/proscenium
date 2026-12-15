// Reporting a fault (S8, INV-36, F1): find the item by tag, scan or the item page's link, say what is
// wrong and whether it is unsafe, then add up to four photos to the fault once it exists.
import type { ReportedItem, ReportResult } from '../../shared/faults'

export const PHOTO_LIMIT = 4 // not-policy: the slot's count, part 4
const PHOTO_SLOT = 'inventory.fault-photo'

export function useFaultReport() {
  const { t } = useT()
  const route = useRoute()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const blank = () => ({ code: '', description: '', unsafe: true, photos: [] as File[] })
  const state = reactive(blank())
  const found = ref<ReportedItem | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const notFound = ref(false)
  const productionId = computed(() => typeof route.query.production === 'string' ? route.query.production : undefined)

  async function find(code = state.code): Promise<void> {
    notFound.value = false
    if (!code.trim()) return
    try {
      found.value = await $api<ReportedItem>('/api/inventory/faults/item', { query: { code } })
      state.code = found.value.tag
    }
    catch {
      found.value = null
      notFound.value = true
    }
  }

  // A tag typed and not looked up yet is looked up on sending, so "Find" is never a required step.
  async function validate() {
    if (!found.value && state.code.trim()) await find()
    const errors: { name: string, message: string }[] = []
    if (!found.value) errors.push({ name: 'code', message: t(notFound.value ? 'inventory.fault.no-item' : 'inventory.fault.item-needed') })
    if (!state.description.trim()) errors.push({ name: 'description', message: t('inventory.fault.description-needed') })
    if (state.photos.length > PHOTO_LIMIT) errors.push({ name: 'photos', message: t('inventory.fault.photos-too-many', { count: PHOTO_LIMIT }) })
    return errors
  }

  const upload = (faultId: string, file: File) => $api('/api/core/files', {
    method: 'POST', query: { slot: PHOTO_SLOT, owner: faultId, name: file.name }, body: file, headers: { 'content-type': file.type || 'application/octet-stream' },
  })

  /** Reports it and adds the photos; a lead goes to the fault, anyone else can report the next one. */
  async function submit(): Promise<void> {
    refusal.value = null
    try {
      const answer = await $api<ReportResult>('/api/inventory/faults', {
        method: 'POST', body: { itemId: found.value!.itemId, description: state.description, unsafe: state.unsafe, ...productionId.value ? { productionId: productionId.value } : {} },
      })
      const unsent = (await Promise.allSettled(state.photos.map(f => upload(answer.faultId, f)))).filter(r => r.status === 'rejected').length
      toast.add({ title: t('inventory.fault.reported'), description: unsent ? t('inventory.fault.photos-failed', { count: unsent }) : undefined, color: unsent ? 'warning' : 'success' })
      if (answer.canManage) return void await navigateTo(`/console/inventory/faults/${answer.faultId}`)
      Object.assign(state, blank())
      found.value = null
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  onMounted(() => {
    if (typeof route.query.item === 'string') void find(route.query.item)
  })

  return { state, found, refusal, productionId, find, validate, submit }
}
