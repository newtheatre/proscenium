<!-- Adding Gift Aid to a gift already given (G6): from the thanks page, or the emailed link (P5). -->
<script setup lang="ts">
const props = defineProps<{ offer: GiftAidOffer, path: string, amountMinor: number, currency: string }>()
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const { declaration, validate, body } = useGiftAidDeclaration(true)
const formEl = useFormRef('formEl')
const { refusal, post } = useDeclarationPost(formEl)

async function add() {
  if (await post(props.path, body(props.offer), t('fundraising.gift-aid.added'))) emit('added')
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
