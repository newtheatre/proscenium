<!-- While a floating tab is being settled (BAR-28): an address for its receipt, typed by staff and never
     taken as anyone's account. A valid one goes with the payment; a blank one sends nothing. -->
<script setup lang="ts">
import { receiptEmail } from '../../server/input'

const model = defineModel<string>({ required: true })
const { t } = useT()
const wrong = computed(() => !!model.value.trim() && !receiptEmail.safeParse(model.value.trim()).success)
</script>

<template>
  <UFormField
    :label="t('bar.tabs.receipt.label')"
    :help="t('bar.tabs.receipt.help')"
    :error="wrong ? t('bar.tabs.receipt.wrong') : undefined"
    class="mb-3"
  >
    <UInput
      v-model="model"
      type="email"
      autocomplete="off"
      inputmode="email"
      class="sm:max-w-sm"
      :placeholder="t('bar.tabs.receipt.placeholder')"
    />
  </UFormField>
</template>
