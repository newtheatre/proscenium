<!-- Who is declaring (HMRC's schedule): title, names, house name or number and postcode, or that they
     live outside the UK. Used by the donor's Gift Aid box and by staff entering or replacing a form. -->
<script setup lang="ts">
const declaration = defineModel<DeclarationState>('declaration', { required: true })
const { t } = useT()
</script>

<template>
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
