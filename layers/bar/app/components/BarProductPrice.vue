<!-- A size's price on one list, from now or later; an empty amount takes the size off that list. A
     price set from now that replaced the list's own can be undone by setting the old one again. -->
<script setup lang="ts">
import { priceInput } from '../../server/input'
import { priceOf, type PriceList, type Variant } from '../composables/useBarProduct'

const target = defineModel<{ variant: Variant, list: PriceList } | null>('target', { required: true })
const props = defineProps<{ refresh: () => Promise<unknown> }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { offer } = useUndo()
const formEl = useTemplateRef<{ setErrors: (errors: FieldError[]) => void }>('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const pricing = ref<{ variant: Variant, list: PriceList, amountMinor: number | null, later: boolean, effectiveFrom: number | null } | null>(null)
watch(target, (now) => {
  refusal.value = null
  pricing.value = now ? { variant: now.variant, list: now.list, amountMinor: priceOf(now.variant, now.list)?.amountMinor ?? null, later: false, effectiveFrom: null } : null
}, { immediate: true })
const priceBody = () => {
  const p = pricing.value!
  return { variantId: p.variant.id, priceListId: p.list.id, amountMinor: p.amountMinor, effectiveFrom: p.later && p.effectiveFrom ? p.effectiveFrom : undefined }
}
const validate = () => [...bodyErrors(priceInput, priceBody()), ...needs({ effectiveFrom: pricing.value?.later ? pricing.value.effectiveFrom : true })]
async function save() {
  refusal.value = null
  const p = pricing.value!
  const was = priceOf(p.variant, p.list)
  const undoable = !p.later && was?.from === 'list'
  try {
    await $api('/api/bar/prices', { method: 'POST', body: priceBody() })
    target.value = null
    const back = { variantId: p.variant.id, priceListId: p.list.id, amountMinor: was?.amountMinor ?? null }
    offer(t('bar.screens.product.price-saved'), undoable
      ? async () => {
        await $api('/api/bar/prices', { method: 'POST', body: back })
        await props.refresh()
      }
      : undefined)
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
    :title="pricing ? t('bar.screens.product.price-title', { size: pricing.variant.name, list: pricing.list.name }) : ''"
    @update:open="v => { if (!v) target = null }"
  >
    <template #body>
      <UForm
        v-if="pricing"
        id="bar-price"
        ref="formEl"
        :state="pricing"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.product.price')"
          :help="pricing.list.standard ? t('bar.screens.product.price-help-standard') : t('bar.screens.product.price-help')"
          name="amountMinor"
        >
          <FieldMoney v-model="pricing.amountMinor" />
        </UFormField>
        <UCheckbox
          v-model="pricing.later"
          :label="t('bar.screens.product.later')"
        />
        <UFormField
          v-if="pricing.later"
          :label="t('bar.screens.product.from')"
          name="effectiveFrom"
          required
        >
          <FieldDateTime
            v-model="pricing.effectiveFrom"
            :min="Date.now()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-price"
        :label="t('bar.screens.product.save-price')"
      />
    </template>
  </UModal>
</template>
