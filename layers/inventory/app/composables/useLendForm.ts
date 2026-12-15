// Lending straight from a department (INV-21): the form's state, the department's lendable kit to
// choose from, and the send. A clash comes back naming each item in the way.
import type { ItemsList } from '../../shared/items'

export function useLendForm(departments: Ref<{ id: string, name: string }[]>, loanDays?: Ref<number | undefined>) {
  const { t } = useT()
  const { today, addDays } = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { data: catalogue } = useAPI<ItemsList>('/api/inventory/items', { key: 'inventory:items' })
  const form = reactive({
    departmentId: departments.value[0]?.id as string | undefined, kind: 'outside' as 'member' | 'outside', borrowerAccountId: undefined as string | undefined,
    borrowerName: '', borrowerEmail: '', purpose: '', dates: { start: '', end: '' }, itemIds: [] as string[],
  })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  watch(() => form.departmentId, () => { form.itemIds = [] })
  // The dates start at today and the usual loan length (inventory.loans.default-length).
  watch(() => loanDays?.value, (days) => {
    if (days && !form.dates.start) form.dates = { start: today(), end: addDays(today(), days) }
  }, { immediate: true })
  // "Lend" on an item's page arrives with that item chosen, in its department.
  const asked = useRoute().query.item
  watch(catalogue, async (c) => {
    const item = typeof asked === 'string' ? c?.items.find(i => i.id === asked) : undefined
    if (!item || form.itemIds.length || !departments.value.some(d => d.id === item.departmentId)) return
    form.departmentId = item.departmentId
    await nextTick()
    form.itemIds = [item.id]
  }, { immediate: true })

  const itemItems = computed(() => (catalogue.value?.items ?? [])
    .filter(i => i.departmentId === form.departmentId && i.lendable && i.state === 'active')
    .map(i => ({ value: i.id, label: `${i.tag} · ${i.name}` })))
  const kindItems = computed(() => (['outside', 'member'] as const).map(v => ({ value: v, label: t(`inventory.lend.kind.${v}`) })))
  // The items in the way, by name, from the refusal's detail.
  const clashes = computed(() => Object.keys(refusal.value?.detail ?? {}).map(id => itemItems.value.find(i => i.value === id)?.label ?? id))

  // A label scanned at the counter joins the items, switching to its department while nothing is chosen.
  function addScanned(code: string): boolean {
    const read = readLabel(code)
    const item = catalogue.value?.items.find(i => 'itemId' in read ? i.id === read.itemId : i.tag === read.tag)
    if (!item || !item.lendable || item.state !== 'active' || !departments.value.some(d => d.id === item.departmentId)) return false
    if (item.departmentId !== form.departmentId && form.itemIds.length) return false
    form.departmentId = item.departmentId
    void nextTick(() => { if (!form.itemIds.includes(item.id)) form.itemIds = [...form.itemIds, item.id] })
    return true
  }

  async function send(): Promise<string | null> {
    refusal.value = null
    try {
      const { loanId } = await $api<{ loanId: string }>('/api/inventory/loans', { method: 'POST', body: {
        departmentId: form.departmentId, kind: form.kind, borrowerAccountId: form.kind === 'member' ? form.borrowerAccountId : null,
        borrowerName: form.kind === 'outside' ? form.borrowerName : null, borrowerEmail: form.kind === 'outside' ? form.borrowerEmail : null,
        purpose: form.purpose, startsOn: form.dates.start, dueBackOn: form.dates.end, itemIds: form.itemIds,
      } })
      return loanId
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return null
    }
  }

  return { form, refusal, itemItems, kindItems, clashes, addScanned, send }
}
