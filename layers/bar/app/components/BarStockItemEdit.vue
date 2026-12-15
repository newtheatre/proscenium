<!-- A stock item, new or changed. A pack's size is kept in base units but may be typed in litres or
     kilograms (50 l, not 50000 ml); the form says beside its fields what is missing, and a category
     is needed once there are any, so no item is left off every count by category. -->
<script setup lang="ts">
import type { StockSetupItem } from '../composables/useBarStockSetup'

const target = defineModel<{ item?: StockSetupItem } | null>('target', { required: true })
const props = defineProps<{ categories: { id: string, name: string }[], refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const { toRefusal, fieldErrors } = useRefusal()
const { countWord } = useStockAmounts()
const toast = useToast()
const formEl = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const LARGE = 1000 // not-policy: a litre in ml, a kilogram in g
const unitItems = computed(() => (['each', 'ml', 'g'] as const).map(u => ({ value: u, label: t(`bar.screens.stock.units.${u}`) })))
const scaleItems = (u: StockUnit) => u === 'each' ? [] : [{ value: 1, label: t(`bar.screens.stock.units.${u}`) }, { value: LARGE, label: t(`bar.screens.stock.units.large-${u}`) }]
const categoryItems = computed(() => [{ value: 'none', label: t('bar.screens.stock.no-category') }, ...props.categories.map(c => ({ value: c.id, label: c.name }))])
const item = ref<{ id: string | null, name: string, categoryId: string, baseUnit: StockUnit, packAmount: number | null, packScale: number, packName: string, countUnitSize: number | null, costMinor: number | null, reorderLevel: number | null, weighed: boolean, fullWeightG: number | null, emptyWeightG: number | null, moved: boolean } | null>(null)
const packSize = computed(() => item.value?.packAmount ? Math.round(item.value.packAmount * (item.value.baseUnit === 'each' ? 1 : item.value.packScale)) : null)
watch(target, (now) => {
  const i = now?.item
  const large = !!i && i.baseUnit !== 'each' && i.packSize % LARGE === 0
  refusal.value = null
  if (!now) item.value = null
  else if (i) item.value = { id: i.id, name: i.name, categoryId: i.categoryId ?? 'none', baseUnit: i.baseUnit, packAmount: large ? i.packSize / LARGE : i.packSize, packScale: large ? LARGE : 1, packName: i.packName, countUnitSize: i.countUnitSize, costMinor: i.costMinor, reorderLevel: i.reorderLevel, weighed: i.fullWeightG !== null, fullWeightG: i.fullWeightG, emptyWeightG: i.emptyWeightG, moved: i.levels.length > 0 }
  else item.value = { id: null, name: '', categoryId: 'none', baseUnit: 'ml', packAmount: null, packScale: 1, packName: '', countUnitSize: null, costMinor: null, reorderLevel: null, weighed: false, fullWeightG: null, emptyWeightG: null, moved: false }
}, { immediate: true })
function check() {
  const f = item.value!
  const missing = needs({
    name: f.name,
    packName: f.packName,
    packAmount: f.packAmount ? true : null,
    categoryId: !props.categories.length || f.categoryId !== 'none' ? true : null,
    fullWeightG: f.weighed ? f.fullWeightG : true,
    emptyWeightG: f.weighed ? f.emptyWeightG !== null : true,
  })
  if (f.weighed && f.fullWeightG !== null && f.emptyWeightG !== null && f.fullWeightG <= f.emptyWeightG)
    missing.push({ name: 'fullWeightG', message: t('bar.screens.stock.weights-wrong') })
  return missing
}
// What one counted thing is called, for the hint under the count field.
const countPreview = computed(() => {
  const f = item.value
  if (!f || !packSize.value) return ''
  const size = f.countUnitSize ?? (f.baseUnit === 'each' ? 1 : packSize.value)
  return t('bar.screens.stock.count-preview', { unit: countWord({ baseUnit: f.baseUnit, countUnitSize: size, packSize: packSize.value, packName: f.packName.trim() || undefined }, 2) })
})
async function save() {
  const f = item.value!
  refusal.value = null
  const body = {
    name: f.name, categoryId: f.categoryId === 'none' ? null : f.categoryId, packSize: packSize.value, packName: f.packName,
    // A can or a case counts in ones; a keg or a bottle in itself unless told otherwise.
    countUnitSize: f.countUnitSize ?? (f.baseUnit === 'each' ? 1 : packSize.value), costMinor: f.costMinor, reorderLevel: f.reorderLevel,
    fullWeightG: f.weighed ? f.fullWeightG : null, emptyWeightG: f.weighed ? f.emptyWeightG : null,
    ...(f.moved ? {} : { baseUnit: f.baseUnit }),
  }
  try {
    if (f.id) await $api(`/api/bar/stock/items/${f.id}` as string, { method: 'PATCH', body })
    else await $api('/api/bar/stock/items', { method: 'POST', body: { ...body, baseUnit: f.baseUnit } })
    toast.add({ title: t('bar.screens.stock.item-saved'), color: 'success' })
    target.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    // The server names the body's packSize; the field that types it is packAmount.
    formEl.value?.setErrors(fieldErrors(refusal.value).map(x => x.name === 'packSize' ? { ...x, name: 'packAmount' } : x))
  }
}
</script>

<template>
  <UModal
    :open="!!target"
    :title="item?.id ? t('bar.screens.stock.edit-item') : t('bar.screens.stock.new-item')"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="item"
        id="bar-stock-item"
        ref="formEl"
        :state="item"
        :validate="check"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.stock.name')"
          :help="t('bar.screens.stock.name-help')"
          name="name"
          required
        >
          <UInput v-model="item.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.unit')"
          :help="item.moved ? t('bar.screens.stock.unit-fixed') : t('bar.screens.stock.unit-help')"
          name="baseUnit"
        >
          <USelect
            v-model="item.baseUnit"
            :items="unitItems"
            :disabled="item.moved"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.pack-name')"
          :help="t('bar.screens.stock.pack-name-help')"
          name="packName"
          required
        >
          <UInput v-model="item.packName" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.pack-size')"
          :help="t('bar.screens.stock.pack-size-help')"
          name="packAmount"
          required
        >
          <UFieldGroup>
            <FieldNumber
              v-model="item.packAmount"
              :min="0"
              :step="item.baseUnit !== 'each' && item.packScale === LARGE ? 0.1 : 1"
              :format-options="{ maximumFractionDigits: item.baseUnit !== 'each' && item.packScale === LARGE ? 3 : 0 }"
            />
            <USelect
              v-if="item.baseUnit !== 'each'"
              v-model="item.packScale"
              :items="scaleItems(item.baseUnit)"
              :aria-label="t('bar.screens.stock.pack-size-unit')"
              class="w-28"
            />
            <UBadge
              v-else
              color="neutral"
              variant="outline"
              size="lg"
              :label="t('bar.screens.stock.units.each')"
            />
          </UFieldGroup>
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.cost')"
          :help="t('bar.screens.stock.cost-help')"
          name="costMinor"
        >
          <FieldMoney v-model="item.costMinor" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.stock.category')"
          :help="t('bar.screens.stock.category-help')"
          name="categoryId"
          :required="!!categories.length"
        >
          <USelectMenu
            v-model="item.categoryId"
            :items="categoryItems"
            value-key="value"
          />
        </UFormField>
        <BarStockItemMore
          v-model:count-unit-size="item.countUnitSize"
          v-model:reorder-level="item.reorderLevel"
          v-model:weighed="item.weighed"
          v-model:full-weight-g="item.fullWeightG"
          v-model:empty-weight-g="item.emptyWeightG"
          :base-unit="item.baseUnit"
          :count-placeholder="String(item.baseUnit === 'each' ? 1 : packSize ?? '')"
          :count-preview="countPreview"
        />
        <p
          v-if="item.costMinor !== null && packSize"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.stock.cost-per', { amount: money(item.costMinor), pack: item.packName || t('bar.screens.stock.pack-fallback') }) }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-stock-item"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
