<!-- A bar product's own fields, the choices it asks at the till, and whether it can be a mixer. -->
<script setup lang="ts">
import { productPatch } from '../../server/input'
import type { Product, ProductGroup } from '../composables/useBarProduct'

const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ product: Product, categories: { id: string, name: string }[], groups: ProductGroup[], isMixer: boolean, refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const taxRegistered = useTaxRegistered()
const formEl = useTemplateRef<{ setErrors: (errors: FieldError[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const editing = ref<{ name: string, categoryId: string, age: 'category' | 'yes' | 'no', taxCode: string | null, groupIds: string[], mixer: boolean } | null>(null)
const categoryItems = computed(() => props.categories.map(c => ({ value: c.id, label: c.name })))
const groupItems = computed(() => props.groups.map(g => ({ value: g.id, label: g.name })))
const ageItems = computed(() => [
  { value: 'category', label: t('bar.screens.add-product.age-as-category-plain') },
  { value: 'yes', label: t('bar.screens.product.age-yes') },
  { value: 'no', label: t('bar.screens.product.age-no') },
])
watch(open, (now) => {
  const p = props.product
  refusal.value = null
  editing.value = now ? { name: p.name, categoryId: p.categoryId, age: p.ageFromCategory ? 'category' : p.ageRestricted ? 'yes' : 'no', taxCode: p.taxCode, groupIds: [...p.groupIds], mixer: props.isMixer } : null
}, { immediate: true })
const productBody = () => {
  const { name, categoryId, age, taxCode } = editing.value!
  return { name, categoryId, ageRestricted: age === 'category' ? null : age === 'yes', ...(taxRegistered.value ? { taxCode } : {}) }
}
async function save() {
  const { groupIds, mixer } = editing.value!
  const fields = productBody()
  const id = props.product.id
  refusal.value = null
  try {
    if (groupIds.join() !== props.product.groupIds.join()) await $api(`/api/bar/products/${id}/choices` as string, { method: 'POST', body: { groupIds } })
    if (mixer !== props.isMixer) await $api(`/api/bar/products/${id}/mixer` as string, { method: 'POST', body: { on: mixer } })
    await $api(`/api/bar/products/${id}` as string, { method: 'PATCH', body: fields })
    await props.refresh()
    open.value = false
    toast.add({ title: t('bar.screens.product.saved'), color: 'success' })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.screens.product.edit')"
  >
    <template #body>
      <UForm
        v-if="editing"
        id="bar-product-edit"
        ref="formEl"
        :state="editing"
        :validate="() => bodyErrors(productPatch, productBody())"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.products.name')"
          name="name"
          required
        >
          <UInput v-model="editing.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.products.category')"
          name="categoryId"
        >
          <USelectMenu
            v-model="editing.categoryId"
            :items="categoryItems"
            value-key="value"
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.product.age-check')"
          :help="t('bar.screens.products.age-check-help')"
          name="ageRestricted"
        >
          <USelect
            v-model="editing.age"
            :items="ageItems"
          />
        </UFormField>
        <UFormField
          v-if="taxRegistered"
          :label="t('finance.screens.tax-code-select.label')"
          :help="t('finance.screens.tax-code-select.help')"
          name="taxCode"
        >
          <FinanceTaxCodeSelect
            v-model="editing.taxCode"
            usual
          />
        </UFormField>
        <UFormField
          :label="t('bar.screens.product.choices')"
          :help="t('bar.screens.product.choices-help')"
          name="groupIds"
        >
          <USelectMenu
            v-model="editing.groupIds"
            :items="groupItems"
            value-key="value"
            multiple
            :placeholder="t('bar.screens.product.no-choices')"
          />
        </UFormField>
        <UCheckbox
          v-model="editing.mixer"
          :label="t('bar.screens.product.mixer-tick')"
          :description="t('bar.screens.product.mixer-help')"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-product-edit"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
