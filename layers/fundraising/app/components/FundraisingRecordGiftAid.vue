<!-- A signed Gift Aid form handed in with a recorded gift (FR-16, FR-24): it covers that gift only, so a
     donor with no account or email address can still give with Gift Aid. Offered to Gift Aid officers. -->
<script setup lang="ts">
defineProps<{ offer: GiftAidOffer, latest: string }>()
const declaration = defineModel<DeclarationState>('declaration', { required: true })
const madeOn = defineModel<string>('madeOn', { required: true })
const { t } = useT()
</script>

<template>
  <FieldGroup :title="t('fundraising.record.gift-aid')">
    <UCheckbox
      v-model="declaration.adding"
      :label="t('fundraising.record.paper-form')"
      :description="t('fundraising.record.paper-form-help', { charity: offer.charity })"
    />
    <template v-if="declaration.adding">
      <UFormField
        name="madeOn"
        :label="t('fundraising.declaration.signed-on')"
        required
      >
        <FieldDate
          v-model="madeOn"
          :max="latest"
        />
      </UFormField>
      <FundraisingDeclarantFields v-model:declaration="declaration" />
    </template>
  </FieldGroup>
</template>
