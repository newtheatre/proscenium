<!-- A bar product's allergens, read from the label: two sets of the 14, and where the answer came
     from. Sizes made from stock answer with their recipe's items; the product's own label is for the
     rest, and sizes made only from choices have none: what is picked answers for them. -->
<script setup lang="ts">
import type { Variant } from '../composables/useBarProduct'

const props = defineProps<{ productId: string, variants: Variant[] }>()

const ALLERGENS = ['gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soya', 'milk', 'nuts', 'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs'] as const
type Answer = { contains: string[], mayContain: string[], checked: boolean, checkedAt: number | null }
type StockSize = { variantId: string, name: string, answer: Answer, items: { id: string, name: string, checked: boolean }[] }

const { t } = useT()
const { $api } = useNuxtApp()
const { dateTime } = useDates()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useTemplateRef<{ setErrors: (errors: FieldError[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const allergens = ref<Answer | null>(null)
const stockSizes = ref<StockSize[]>([])
const choiceOnly = ref<string[]>([])
async function load() {
  const read = await $api<{ answer: Answer, sizes: StockSize[], choiceOnly?: string[] }>(`/api/bar/products/${props.productId}/allergens` as string)
  allergens.value = read.answer
  stockSizes.value = read.sizes
  choiceOnly.value = read.choiceOnly ?? []
}
onMounted(load)
const ownLabelUsed = computed(() => props.variants.some(v => v.active && !choiceOnly.value.includes(v.id) && !stockSizes.value.some(s => s.variantId === v.id)))
const named = (keys: string[]) => keys.map(k => t(`bar.allergen.${k}`)).join(', ')
function describeAnswer(a: Answer): string {
  if (!a.checked) return t('bar.screens.product.allergens-unchecked')
  if (!a.contains.length && !a.mayContain.length) return t('bar.screens.product.none-listed')
  return [a.contains.length ? `${t('bar.screens.product.contains')}: ${named(a.contains)}` : null, a.mayContain.length ? `${t('bar.screens.product.may-contain')}: ${named(a.mayContain)}` : null].filter(Boolean).join(' · ')
}
const fromItems = (items: { name: string, checked: boolean }[]) => t('bar.screens.product.allergens-from', { items: items.map(i => i.checked ? i.name : t('bar.screens.product.allergens-item-unchecked', { name: i.name })).join(', ') })
const allergenItems = computed(() => ALLERGENS.map(k => ({ value: k as string, label: t(`bar.allergen.${k}`) })))
const allergenFacts = computed(() => {
  const a = allergens.value
  if (!a?.checked) return [{ label: t('bar.screens.product.allergens-state'), value: t('bar.screens.product.label-unchecked') }]
  return [
    { label: t('bar.screens.product.contains'), value: a.contains.length ? named(a.contains) : t('bar.screens.product.none-listed') },
    { label: t('bar.screens.product.may-contain'), value: a.mayContain.length ? named(a.mayContain) : t('bar.screens.product.none-listed') },
    { label: t('bar.screens.product.checked'), value: dateTime(a.checkedAt!) },
  ]
})

const label = ref<{ contains: string[], mayContain: string[], source: 'label' | 'supplier' | 'other' } | null>(null)
const sourceItems = computed(() => (['label', 'supplier', 'other'] as const).map(s => ({ value: s, label: t(`bar.screens.product.sources.${s}`) })))
function editAllergens() {
  refusal.value = null
  label.value = { contains: [...allergens.value?.contains ?? []], mayContain: [...allergens.value?.mayContain ?? []], source: 'label' }
}
async function save() {
  const l = label.value!
  refusal.value = null
  try {
    await $api(`/api/bar/products/${props.productId}/allergens` as string, { method: 'POST', body: { ...l, mayContain: l.mayContain.filter(k => !l.contains.includes(k)) } })
    label.value = null
    toast.add({ title: t('bar.screens.product.allergens-saved'), color: 'success' })
    await load()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <PageSection
    v-if="allergens"
    :title="t('bar.screens.product.allergens')"
    :description="t('bar.screens.product.allergens-help')"
  >
    <template
      v-if="ownLabelUsed"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-clipboard-check"
        :label="t('bar.screens.product.check-label')"
        @click="editAllergens"
      />
    </template>
    <div class="space-y-4">
      <template v-if="ownLabelUsed">
        <p
          v-if="stockSizes.length"
          class="text-sm text-muted"
        >
          {{ t('bar.screens.product.allergens-own') }}
        </p>
        <FactStrip :facts="allergenFacts" />
      </template>
      <template v-if="stockSizes.length">
        <p class="text-sm text-muted">
          {{ t('bar.screens.product.allergens-from-stock') }}
        </p>
        <RecordList :label="t('bar.screens.product.allergens')">
          <RecordListItem
            v-for="sz in stockSizes"
            :key="sz.variantId"
            :name="sz.name"
            :description="fromItems(sz.items)"
          >
            <span class="text-sm">{{ describeAnswer(sz.answer) }}</span>
          </RecordListItem>
        </RecordList>
      </template>
    </div>
  </PageSection>

  <UModal
    :open="!!label"
    :title="t('bar.screens.product.check-label')"
    @update:open="v => { if (!v) label = null }"
  >
    <template #body>
      <UForm
        v-if="label"
        id="bar-allergens"
        ref="formEl"
        novalidate
        :state="label"
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm text-muted">
          {{ t('bar.screens.product.check-label-help') }}
        </p>
        <UFormField name="contains">
          <UCheckboxGroup
            v-model="label.contains"
            :legend="t('bar.screens.product.contains')"
            :items="allergenItems"
            class="columns-2"
          />
        </UFormField>
        <UFormField
          :help="t('bar.screens.product.may-contain-help')"
          name="mayContain"
        >
          <UCheckboxGroup
            v-model="label.mayContain"
            :legend="t('bar.screens.product.may-contain')"
            :items="allergenItems.filter(i => !label!.contains.includes(i.value))"
            class="columns-2"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.product.source')"
          name="source"
        >
          <USelect
            v-model="label.source"
            :items="sourceItems"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-allergens"
        :label="t('bar.screens.product.allergens-record')"
      />
    </template>
  </UModal>
</template>
