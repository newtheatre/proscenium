<!-- The gift card at online checkout (FR-14, P6, D2): the smaller buttons, Other and "Round up to",
     none chosen; once a gift is added, Remove and, where Gift Aid is on, its box. Removing the gift
     changes nothing else in the basket. -->
<script setup lang="ts">
import type { GiftAidOffer } from '../composables/useGiftAidDeclaration'

interface Options { presets: number[], roundUpMinor: number | null, minMinor: number, maxMinor: number, currency: string, fund: string, giftAid: GiftAidOffer | null }
interface Gift { amountMinor: number, giftAid: ReturnType<ReturnType<typeof useGiftAidDeclaration>['body']> | null }

const props = defineProps<{ modelValue: unknown, amountMinor: number, locked: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [Gift | null] }>()

const { t } = useT()
const { money } = useMoneyText()
const query = computed(() => ({ amountMinor: props.amountMinor }))
const { data } = await useAPI<{ options: Options | null }>('/api/fundraising/checkout/options', { key: 'fundraising:checkout-options', query, watch: [query] })
const options = computed(() => data.value?.options ?? null)
const amount = ref<number | null>(null)
const other = ref(false)
const roundingUp = ref(false)
const { declaration, validate, body } = useGiftAidDeclaration()
const roundUpLabel = computed(() => options.value?.roundUpMinor ? t('fundraising.checkout.round-up', { total: money(props.amountMinor + options.value.roundUpMinor, options.value.currency) }) : null)

function choose(preset: number | null) {
  roundingUp.value = false
  other.value = preset === null
  amount.value = preset
}
function roundUp() {
  other.value = false
  roundingUp.value = true
  amount.value = options.value!.roundUpMinor
}
function remove() {
  choose(null)
  other.value = false
  declaration.adding = false
}
// The basket clears the card after a refusal: start again. A null while the gift is incomplete is
// only the card's own answer coming back.
watch(() => props.modelValue, (value) => { if (value === null && amount.value && !validate().length) remove() })
// A round-up follows the basket's amount; a chosen amount stays as chosen.
watch(() => options.value?.roundUpMinor, (now) => { if (roundingUp.value && now) amount.value = now })
watch([amount, declaration], () => {
  const ok = !!amount.value && amount.value > 0 && !validate().length
  emit('update:modelValue', ok ? { amountMinor: amount.value!, giftAid: body(options.value?.giftAid ?? null) ?? null } : null)
}, { deep: true })
</script>

<template>
  <fieldset
    v-if="options"
    :disabled="locked"
    class="space-y-4"
  >
    <p class="text-sm text-muted">
      {{ t('fundraising.checkout.help', { fund: options.fund }) }}
    </p>
    <FundraisingAmountChoice
      v-model="amount"
      v-model:other="other"
      :options="options"
      @choose="choose"
    />
    <UButton
      v-if="roundUpLabel"
      :label="roundUpLabel"
      :variant="roundingUp ? 'solid' : 'outline'"
      :color="roundingUp ? 'primary' : 'neutral'"
      :aria-pressed="roundingUp"
      @click="roundUp"
    />
    <template v-if="amount">
      <FundraisingGiftAidFields
        v-if="options.giftAid"
        v-model:declaration="declaration"
        :offer="options.giftAid"
        :amount-minor="amount"
        :currency="options.currency"
        optional
      />
      <UButton
        :label="t('fundraising.checkout.remove')"
        icon="i-lucide-x"
        variant="ghost"
        color="neutral"
        @click="remove"
      />
    </template>
  </fieldset>
</template>
