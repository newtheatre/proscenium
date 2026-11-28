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
      <div class="grid gap-4 sm:grid-cols-[6rem_1fr_1fr]">
        <UFormField
          name="title"
          :label="t('fundraising.gift-aid.title')"
        >
          <UInput
            v-model="declaration.title"
            autocomplete="honorific-prefix"
            maxlength="4"
          />
        </UFormField>
        <UFormField
          name="firstName"
          :label="t('fundraising.gift-aid.first-name')"
          required
        >
          <UInput
            v-model="declaration.firstName"
            autocomplete="given-name"
            maxlength="35"
          />
        </UFormField>
        <UFormField
          name="lastName"
          :label="t('fundraising.gift-aid.last-name')"
          required
        >
          <UInput
            v-model="declaration.lastName"
            autocomplete="family-name"
            maxlength="35"
          />
        </UFormField>
      </div>
      <div class="grid gap-4 sm:grid-cols-2">
        <UFormField
          name="house"
          :label="t('fundraising.gift-aid.house')"
          required
        >
          <UInput
            v-model="declaration.house"
            autocomplete="address-line1"
            maxlength="40"
          />
        </UFormField>
        <UFormField
          v-if="!declaration.overseas"
          name="postcode"
          :label="t('fundraising.gift-aid.postcode-label')"
          required
        >
          <UInput
            v-model="declaration.postcode"
            autocomplete="postal-code"
            maxlength="10"
          />
        </UFormField>
      </div>
      <UFormField name="overseas">
        <UCheckbox
          v-model="declaration.overseas"
          :label="t('fundraising.gift-aid.overseas')"
        />
      </UFormField>
    </template>
  </FieldGroup>
</template>
