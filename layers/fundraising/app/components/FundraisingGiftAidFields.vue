<!-- The Gift Aid box (FR-20, FR-22): what Gift Aid adds, a tick to add it, then the declaration and
     the donor's name, house and postcode. On the Give page the tick starts empty; elsewhere it is given. -->
<script setup lang="ts">
const props = defineProps<{ offer: GiftAidOffer, amountMinor?: number | null, currency: string, optional?: boolean }>()
const declaration = defineModel<DeclarationState>('declaration', { required: true })
const { t } = useT()
const { money } = useMoneyText()
const worth = computed(() => props.amountMinor ? money(Math.floor(props.amountMinor * props.offer.ratePercent / 100), props.currency) : '') // not-policy: a percentage
const scopeItems = computed(() => (['enduring', 'single'] as const).map(value => ({ value, label: t(`fundraising.gift-aid.scope.${value}`) })))
</script>

<template>
  <FieldGroup :title="worth ? t('fundraising.gift-aid.box-title-worth', { worth }) : t('fundraising.gift-aid.box-title')">
    <p class="text-sm text-muted">
      {{ t('fundraising.gift-aid.box-help', { charity: offer.charity, rate: offer.ratePercent }) }}
    </p>
    <UFormField
      v-if="optional"
      name="adding"
    >
      <UCheckbox
        v-model="declaration.adding"
        :label="t('fundraising.gift-aid.add')"
      />
    </UFormField>
    <template v-if="declaration.adding">
      <FundraisingGiftAidWording />
      <UFormField
        name="scope"
        :label="t('fundraising.gift-aid.scope.label')"
      >
        <URadioGroup
          v-model="declaration.scope"
          :items="scopeItems"
        />
      </UFormField>
      <FundraisingDeclarantFields v-model:declaration="declaration" />
    </template>
  </FieldGroup>
</template>
