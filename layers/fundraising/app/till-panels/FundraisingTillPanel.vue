<!-- The Donation panel in the till (D1, FR-15): an amount from the theatre's buttons or typed, the
     fund (the default unless the seller picks another) and, if the donor wants the thanks and the
     Add Gift Aid link, their email. The till adds the gift to the payment and takes the money. -->
<script setup lang="ts">
import type { GiveOptions } from '../composables/useGive'

type Options = Pick<GiveOptions, 'presets' | 'maxMinor' | 'currency' | 'funds'>
interface Gift { amountMinor: number, fundId: string | null, email: string | null }

// The till also passes its summary, which the till shows itself; it is not an attribute of the panel.
defineOptions({ inheritAttrs: false })
const props = defineProps<{ modelValue: unknown, locked: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [Gift | null] }>()

const { t } = useT()
const { toRefusal } = useRefusal()
const { data: options, error } = await useAPI<Options>('/api/fundraising/desk/options', { key: 'fundraising:desk-options' })
const amount = ref<number | null>(null)
const other = ref(false)
const fundId = ref<string | undefined>(undefined)
const email = ref('')
const refusal = computed(() => error.value ? toRefusal(error.value) : null)
const choice = computed(() => options.value ? { ...options.value, minMinor: 1 } : null)
const fundItems = computed(() => (options.value?.funds ?? []).map(f => ({ value: f.id, label: f.name })))
const emailOk = computed(() => !email.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()))

function choose(preset: number | null) {
  other.value = preset === null
  amount.value = preset
}

// Sends the gift to the till whenever it is complete, and nothing while it is not.
watch([amount, fundId, email], () => {
  const ok = !!amount.value && amount.value > 0 && emailOk.value
  emit('update:modelValue', ok ? { amountMinor: amount.value!, fundId: fundId.value ?? null, email: email.value.trim() || null } : null)
})

// The till empties every panel after a payment: start again. A null while the gift is still
// incomplete is only the panel's own answer coming back.
watch(() => props.modelValue, (value) => {
  if (value === null && amount.value && emailOk.value) {
    amount.value = null
    other.value = false
    email.value = ''
    fundId.value = undefined
  }
})
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <template v-if="choice">
      <fieldset
        :disabled="locked"
        class="space-y-4"
      >
        <FundraisingAmountChoice
          v-model="amount"
          v-model:other="other"
          :options="choice"
          @choose="choose"
        />
        <UFormField
          v-if="fundItems.length > 1"
          name="fundId"
          :label="t('fundraising.desk.fund')"
          :help="t('fundraising.desk.fund-help')"
        >
          <USelect
            v-model="fundId"
            :items="fundItems"
            :placeholder="options?.funds.find(f => f.isDefault)?.name"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('fundraising.desk.email')"
          :help="t('fundraising.desk.email-help')"
          :error="emailOk ? undefined : t('fundraising.desk.email-wrong')"
        >
          <UInput
            v-model="email"
            type="email"
            autocomplete="off"
          />
        </UFormField>
      </fieldset>
    </template>
  </div>
</template>
