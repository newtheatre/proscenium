<!-- Writing stock off, or moving it between locations: one item, an amount typed in the unit people
     count in, in packs or in base units. Taking more than a location holds is said and asked about. -->
<script setup lang="ts">
import type { StockAct, StockPlace } from '../composables/useBarStockLevels'

const act = defineModel<StockAct | null>('act', { required: true })
const props = defineProps<{ locations: StockPlace[], reasons: { id: string, label: string }[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const { offer } = useUndo()
const { number, amount: stockAmount, entryUnits } = useStockAmounts()
const { amount } = useBarStockLevelWords()
const toast = useToast()

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const actForm = useFormRef('actForm')
watch(act, (a, before) => {
  if (a && a !== before) refusal.value = null
})
const locationItems = computed(() => props.locations.map(l => ({ value: l.id, label: l.name })))
const locationName = (id: string) => props.locations.find(l => l.id === id)?.name ?? ''
const actUnits = computed(() => act.value ? entryUnits(act.value.item) : [])
// What was typed, in base units: what the server is sent.
const baseQuantity = computed(() => {
  const a = act.value
  if (!a?.quantity) return 0
  return Math.round(a.quantity * (actUnits.value.find(u => u.value === a.unit)?.size ?? 1))
})
const held = computed(() => act.value ? levelAt(act.value.item, act.value.locationId) ?? 0 : 0)
const takesTooMuch = computed(() => !!act.value?.locationId && baseQuantity.value > held.value)
const otherLocations = computed(() => locationItems.value.filter(l => l.value !== act.value?.locationId))
const reasonItems = computed(() => props.reasons.map(r => ({ value: r.id, label: r.label })))
async function save() {
  const a = act.value!
  refusal.value = null
  const quantity = baseQuantity.value
  // Taking more than is there is allowed (a level may go below nought until a count), but asked about.
  if (takesTooMuch.value) {
    const ok = await confirm({
      verb: a.kind === 'waste' ? t('bar.screens.stock-levels.waste') : t('bar.screens.stock-levels.move'),
      thing: t('bar.screens.stock-levels.amount-of', { amount: stockAmount(a.item, quantity), name: a.item.name }),
      consequence: t('bar.screens.stock-levels.more-than-held-consequence', { location: locationName(a.locationId), amount: amount(a.item, held.value) }),
    })
    if (!ok) return
  }
  const lines = [{ stockItemId: a.item.id, quantity }]
  try {
    if (a.kind === 'waste') {
      await $api('/api/bar/stock/wastage', { method: 'POST', body: { locationId: a.locationId, reasonTermId: a.reasonId, lines } })
      toast.add({ title: t('bar.screens.stock-levels.wasted', { name: a.item.name }), color: 'success' })
    }
    else {
      await $api('/api/bar/stock/transfers', { method: 'POST', body: { fromLocationId: a.locationId, toLocationId: a.toLocationId, lines } })
      // A move is undone by moving it back.
      offer(t('bar.screens.stock-levels.moved', { name: a.item.name }), async () => {
        await $api('/api/bar/stock/transfers', { method: 'POST', body: { fromLocationId: a.toLocationId, toLocationId: a.locationId, lines } })
        await props.refresh()
      })
    }
    act.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const needsFor = (a: StockAct) => needs({
  locationId: a.locationId,
  quantity: baseQuantity.value >= 1 ? true : null,
  reasonId: a.kind === 'waste' ? a.reasonId : true,
  toLocationId: a.kind === 'move' ? a.toLocationId : true,
})
</script>

<template>
  <UModal
    :open="!!act"
    :title="act ? t(act.kind === 'waste' ? 'bar.screens.stock-levels.waste-title' : 'bar.screens.stock-levels.move-title', { name: act.item.name }) : ''"
    @update:open="v => { if (!v) act = null }"
  >
    <template #body>
      <UForm
        v-if="act"
        id="bar-stock-act"
        ref="actForm"
        :state="act"
        :validate="() => needsFor(act!)"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="act.kind === 'waste' ? t('bar.screens.stock-levels.location') : t('bar.screens.stock-levels.from')"
          name="locationId"
          required
        >
          <USelectMenu
            v-model="act.locationId"
            :items="locationItems"
            value-key="value"
          />
        </UFormField>
        <UFormField
          v-if="act.kind === 'move'"
          :label="t('bar.screens.stock-levels.to')"
          name="toLocationId"
          required
        >
          <USelectMenu
            v-model="act.toLocationId"
            :items="otherLocations"
            value-key="value"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock-levels.quantity')"
          :help="act.locationId ? t('bar.screens.stock-levels.holds', { amount: amount(act.item, held) }) : undefined"
          name="quantity"
          required
        >
          <UFieldGroup>
            <FieldNumber
              v-model="act.quantity"
              :min="0"
              :step="act.unit === 'base' ? 1 : 0.1"
              :format-options="{ maximumFractionDigits: act.unit === 'base' ? 0 : 2 }"
            />
            <USelect
              v-model="act.unit"
              :items="actUnits"
              :aria-label="t('bar.screens.stock-levels.quantity-unit')"
              class="w-32"
            />
          </UFieldGroup>
        </UFormField>
        <p
          v-if="baseQuantity && act.unit !== 'base'"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.stock-levels.in-base', { amount: `${number(baseQuantity, 0)} ${t(`bar.screens.stock.units.${act.item.baseUnit}`)}` }) }}
        </p>
        <UAlert
          v-if="takesTooMuch"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('bar.screens.stock-levels.more-than-held', { location: locationName(act.locationId), amount: amount(act.item, held) })"
        />
        <UFormField
          v-if="act.kind === 'waste'"
          :label="t('bar.screens.stock-levels.reason')"
          name="reasonId"
          required
        >
          <USelectMenu
            v-model="act.reasonId"
            :items="reasonItems"
            value-key="value"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-stock-act"
        :loading="actForm?.loading"
        :label="act?.kind === 'waste' ? t('bar.screens.stock-levels.waste') : t('bar.screens.stock-levels.move')"
      />
    </template>
  </UModal>
</template>
