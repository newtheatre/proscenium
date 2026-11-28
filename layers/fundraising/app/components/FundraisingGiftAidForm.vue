<!-- Adding Gift Aid to a gift already given (G6): from the thanks page, or the emailed link (P5). -->
<script setup lang="ts">
const props = defineProps<{ offer: GiftAidOffer, path: string, amountMinor: number, currency: string }>()
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const { declaration, validate, body } = useGiftAidDeclaration(true)
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
let key = crypto.randomUUID()

async function add() {
  refusal.value = null
  try {
    await $api(props.path, { method: 'POST', body: body(props.offer), headers: { 'idempotency-key': key } })
    toast.add({ title: t('fundraising.gift-aid.added'), color: 'success' })
    emit('added')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
    key = crypto.randomUUID()
  }
}
</script>

<template>
  <UForm
    ref="formEl"
    :state="declaration"
    :validate="validate"
    class="space-y-4"
    novalidate
    @submit="add"
  >
    <RefusalNotice :refusal="refusal" />
    <FundraisingGiftAidFields
      v-model:declaration="declaration"
      :offer="offer"
      :amount-minor="amountMinor"
      :currency="currency"
    />
    <UButton
      type="submit"
      :loading="formEl?.loading"
      :label="t('fundraising.gift-aid.add-button')"
    />
  </UForm>
</template>
