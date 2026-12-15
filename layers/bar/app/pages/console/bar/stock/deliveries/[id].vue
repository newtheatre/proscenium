<!-- A delivery (S9). A draft: where it goes, the supplier and the delivery note number, then a line per
     item with packs, loose units and the pack cost if it changed. Receiving it moves the stock in at
     once and is final; a mistake is put right by another delivery, by wastage or at the next count.
     A received delivery is its record. "new" starts one. Pressing Enter in the form saves the draft;
     receiving is its own button and asks first, naming what will arrive and where. Items are added
     from a searchable list, several at once; a supplier not on the list yet can be added from the
     supplier box. For someone who records allergens, the form asks "Has the label changed?" about
     each item on it whose label is due a fresh look, before it is received and after. -->
<script setup lang="ts">
import type { LabelDue } from '../../../../../components/BarLabelsDue.vue'
import type { DeliveryItem as FormItem, DeliveryLine as Line } from '../../../../../composables/useBarDelivery'

interface Delivery { id: string, locationId: string, supplierTermId: string | null, supplier: string | null, supplierRef: string | null, state: 'draft' | 'received', createdBy: string, receivedBy: string | null, receivedAt: number | null, createdAt: number, lines: (Line & { quantity: number })[] }
interface FormData { items: FormItem[], locations: { id: string, name: string }[], suppliers: { id: string, label: string }[] }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { $api } = useNuxtApp()
const { dateTime } = useDates()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()

const id = computed(() => route.params.id as string)
const isNew = computed(() => id.value === 'new')
const { data, status, error, refresh } = await useAPI<FormData & { delivery?: Delivery, canAllergens?: boolean, labelsDue?: LabelDue[] }>(
  () => isNew.value ? '/api/bar/stock/deliveries' : `/api/bar/stock/deliveries/${id.value}`,
  { key: `bar:delivery:${id.value}` },
)

const NONE = 'none'
const form = ref<{ locationId: string, supplierTermId: string, supplierRef: string, lines: Line[] }>({ locationId: '', supplierTermId: NONE, supplierRef: '', lines: [] })
watch(data, (d) => {
  if (!d) return
  const v = d.delivery
  form.value = v
    ? { locationId: v.locationId, supplierTermId: v.supplierTermId ?? NONE, supplierRef: v.supplierRef ?? '', lines: v.lines.map(l => ({ stockItemId: l.stockItemId, packs: l.packs, looseUnits: l.looseUnits, packCostMinor: l.packCostMinor })) }
    : { locationId: d.locations.length === 1 ? d.locations[0]!.id : '', supplierTermId: NONE, supplierRef: '', lines: [] }
}, { immediate: true })
const received = computed(() => data.value?.delivery?.state === 'received')

const { itemOf, arriving } = useBarDeliveryItems(() => data.value?.items)
// A supplier typed that is not on the list is added to it, and chosen.
const addingSupplier = ref(false)
async function addSupplier(label: string) {
  refusal.value = null
  addingSupplier.value = true
  try {
    const made = await $api<{ supplierTermId: string }>('/api/bar/stock/suppliers', { method: 'POST', body: { label } })
    data.value?.suppliers.push({ id: made.supplierTermId, label: label.trim() })
    form.value.supplierTermId = made.supplierTermId
    toast.add({ title: t('bar.screens.deliveries.supplier-added', { name: label.trim() }), color: 'success' })
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    addingSupplier.value = false
  }
}
const locationName = computed(() => data.value?.locations.find(l => l.id === form.value.locationId)?.name ?? '')

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// Which of the footer's acts is under way: that button spins and the other waits.
const busy = ref<'save' | 'receive' | null>(null)
const body = () => ({
  locationId: form.value.locationId,
  supplierTermId: form.value.supplierTermId === NONE ? null : form.value.supplierTermId,
  supplierRef: form.value.supplierRef.trim() || null,
  lines: form.value.lines.map(l => ({ stockItemId: l.stockItemId, packs: l.packs || 0, looseUnits: l.looseUnits || 0, packCostMinor: l.packCostMinor })),
})
/** Saves the draft, making it first if it is new, and answers its id. */
async function saveDraft(): Promise<string> {
  if (isNew.value) {
    const made = await $api<{ deliveryId: string }>('/api/bar/stock/deliveries', { method: 'POST', body: body() })
    return made.deliveryId
  }
  await $api(`/api/bar/stock/deliveries/${id.value}` as string, { method: 'PATCH', body: body() })
  return id.value
}
const formEl = useTemplateRef<{ validate: () => Promise<unknown> }>('formEl')
// Receiving is final, so it is asked about first, naming what arrives and where.
async function receive() {
  try {
    await formEl.value?.validate()
  }
  catch {
    return
  }
  const SHOWN = 6 // not-policy: how many lines the question names before "and more"
  const what = form.value.lines.slice(0, SHOWN).map(l => `${arriving(l)} ${itemOf(l.stockItemId)?.name ?? ''}`)
  const more = form.value.lines.length - SHOWN
  const ok = await confirm({
    verb: t('bar.screens.deliveries.receive-verb'),
    thing: t('bar.screens.deliveries.receive-thing', { count: form.value.lines.length, location: locationName.value }),
    consequence: t('bar.screens.deliveries.receive-consequence', { what: more > 0 ? t('bar.screens.deliveries.and-more', { list: what.join('; '), count: more }) : what.join('; ') }),
    button: t('bar.screens.deliveries.receive', { count: form.value.lines.length, location: locationName.value }),
  })
  if (ok) await run('receive')
}
async function run(act: 'save' | 'receive') {
  refusal.value = null
  busy.value = act
  try {
    const deliveryId = await saveDraft()
    if (act === 'receive') {
      await $api(`/api/bar/stock/deliveries/${deliveryId}/receive` as string, { method: 'POST', body: {} })
      toast.add({ title: t('bar.screens.deliveries.received', { location: locationName.value }), color: 'success' })
    }
    else {
      toast.add({ title: t('bar.screens.deliveries.saved'), color: 'success' })
    }
    if (isNew.value) await router.replace(`/console/bar/stock/deliveries/${deliveryId}`)
    else await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = null
  }
}
async function discard() {
  const ok = await confirm({ verb: t('bar.screens.deliveries.discard'), thing: t('bar.screens.deliveries.this-draft'), consequence: t('bar.screens.deliveries.discard-consequence'), button: t('bar.screens.deliveries.discard') })
  if (!ok) return
  try {
    await $api(`/api/bar/stock/deliveries/${id.value}` as string, { method: 'DELETE', body: {} })
    await router.push('/console/bar/stock/deliveries')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const validate = () => needs({ locationId: form.value.locationId })

// Has the label changed? A due item's label is read again here, with the new stock to hand: each
// item on the delivery whose label is due, before it is received and after. A label checked here
// leaves the list without reloading the form, so lines not saved yet stay.
const checking = ref<{ title: string, endpoint: string, contains: string[], mayContain: string[], stockItemId: string } | null>(null)
const checked = ref<string[]>([])
const labelsShown = computed(() => (data.value?.labelsDue ?? []).filter(d => !checked.value.includes(d.stockItemId)
  && (received.value ? data.value!.delivery!.lines : form.value.lines).some(l => l.stockItemId === d.stockItemId)))
async function checkLabel(due: LabelDue) {
  refusal.value = null
  let read: { answer: { contains: string[], mayContain: string[] } }
  try {
    read = await $api(`/api/bar/stock/items/${due.stockItemId}/allergens` as string)
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return
  }
  checking.value = { title: t('bar.screens.choices.allergens-of', { name: due.name }), endpoint: `/api/bar/stock/items/${due.stockItemId}/allergens`, contains: read.answer.contains, mayContain: read.answer.mayContain, stockItemId: due.stockItemId }
}
function labelChecked() {
  if (checking.value) checked.value.push(checking.value.stockItemId)
  checking.value = null
}
const title = computed(() => isNew.value
  ? t('bar.screens.deliveries.new')
  : received.value
    ? t('bar.screens.deliveries.received-title', { location: locationName.value, when: dateTime(data.value!.delivery!.receivedAt!) })
    : t('bar.screens.deliveries.draft-title', { location: locationName.value || t('bar.screens.deliveries.somewhere') }))
</script>

<template>
  <PageFrame
    :title="title"
    long-title
    :trail="[{ label: t('bar.navigation.stock-levels.label'), to: '/console/bar/stock' }, { label: t('bar.screens.stock-tabs.deliveries'), to: '/console/bar/stock/deliveries' }]"
  >
    <template #status>
      <StatusBadge
        v-if="data?.delivery"
        :tone="received ? 'success' : 'warning'"
        :label="t(`bar.screens.deliveries.states.${data.delivery.state}`)"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div
          v-if="received && d.delivery"
          class="space-y-6"
        >
          <RefusalNotice :refusal="refusal" />
          <BarDeliveryReceived
            :delivery="d.delivery"
            :items="d.items"
            :location="locationName"
            :labels-due="labelsShown"
            @check="checkLabel"
          />
        </div>
        <UForm
          v-else
          id="bar-delivery"
          ref="formEl"
          :state="form"
          :validate="validate"
          class="space-y-6"
          novalidate
          @submit="run('save')"
        >
          <RefusalNotice :refusal="refusal" />
          <BarLabelsDue
            v-if="labelsShown.length"
            :due="labelsShown"
            @check="checkLabel"
          />
          <BarDeliveryDetails
            v-model:location-id="form.locationId"
            v-model:supplier-term-id="form.supplierTermId"
            v-model:supplier-ref="form.supplierRef"
            :locations="d.locations"
            :suppliers="d.suppliers"
            :none="NONE"
            :adding="addingSupplier"
            @create="addSupplier"
          />
          <BarDeliveryLines
            v-model:lines="form.lines"
            :items="d.items"
          />
        </UForm>
      </template>
    </DataBoundary>
    <template
      v-if="data && !received"
      #footer
    >
      <div class="flex flex-wrap gap-2">
        <UButton
          :loading="busy === 'receive'"
          :disabled="busy === 'save'"
          :label="form.lines.length && locationName ? t('bar.screens.deliveries.receive', { count: form.lines.length, location: locationName }) : t('bar.screens.deliveries.receive-plain')"
          @click="receive"
        />
        <UButton
          type="submit"
          form="bar-delivery"
          color="neutral"
          variant="outline"
          :loading="busy === 'save'"
          :disabled="busy === 'receive'"
          :label="t('bar.screens.deliveries.save-draft')"
        />
        <UButton
          v-if="!isNew"
          color="error"
          variant="ghost"
          :label="t('bar.screens.deliveries.discard')"
          @click="discard"
        />
      </div>
    </template>
    <BarAllergenDialog
      :target="checking"
      :help="t('bar.screens.stock.allergens-help')"
      @close="checking = null"
      @saved="labelChecked"
    />
  </PageFrame>
</template>
