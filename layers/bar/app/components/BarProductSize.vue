<!-- A bar product's size: new (with its Standard price), or renamed or given a barcode. Open while
     `target` is set; its `variant` is the size being changed, absent for a new one. -->
<script setup lang="ts">
import { variantInput, variantPatch } from '../../server/input'
import type { Variant } from '../composables/useBarProduct'

const target = defineModel<{ variant?: Variant } | null>('target', { required: true })
const props = defineProps<{ productId: string, canPrice: boolean, refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useTemplateRef<{ setErrors: (errors: FieldError[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const size = ref<{ id: string | null, name: string, barcode: string, amountMinor: number | null } | null>(null)
watch(target, (now) => {
  const v = now?.variant
  refusal.value = null
  size.value = !now ? null : v ? { id: v.id, name: v.name, barcode: v.barcode ?? '', amountMinor: null } : { id: null, name: '', barcode: '', amountMinor: null }
}, { immediate: true })
const sizeBody = () => {
  const s = size.value!
  const barcode = s.barcode.trim() || null
  return s.id ? { name: s.name, barcode } : { name: s.name, barcode, amountMinor: props.canPrice ? s.amountMinor : undefined }
}
async function save() {
  const s = size.value!
  refusal.value = null
  try {
    if (s.id) await $api(`/api/bar/variants/${s.id}` as string, { method: 'PATCH', body: sizeBody() })
    else await $api(`/api/bar/products/${props.productId}/variants` as string, { method: 'POST', body: sizeBody() })
    target.value = null
    await props.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    :open="!!target"
    :title="size?.id ? t('bar.screens.product.edit-size') : t('bar.screens.product.add-size')"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="size"
        id="bar-size"
        ref="formEl"
        :state="size"
        :validate="() => bodyErrors(size?.id ? variantPatch : variantInput, sizeBody())"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.product.size-name')"
          :help="t('bar.screens.product.size-name-help')"
          name="name"
          required
        >
          <UInput v-model="size.name" />
        </UFormField>
        <UFormField
          :label="t('bar.screens.product.barcode')"
          :help="t('bar.screens.product.barcode-help')"
          name="barcode"
        >
          <UInput v-model="size.barcode" />
        </UFormField>
        <UFormField
          v-if="!size.id && canPrice"
          :label="t('bar.screens.products.standard-price')"
          name="amountMinor"
        >
          <FieldMoney v-model="size.amountMinor" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-size"
        :label="t('bar.screens.save')"
      />
    </template>
  </UModal>
</template>
