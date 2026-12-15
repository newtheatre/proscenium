<!-- A licence's terms (PD-21, PD-22): what it allows, the billing wording, and how its fee is worked out.
     The fee boxes shown follow the basis. -->
<script setup lang="ts">
import { FEE_BASES, RECORDING, ROYALTY_MEASURES } from '../../shared/rights'
import type { LicenceForm } from '../utils/licenceForm'

defineProps<{ currency?: string }>()
const form = defineModel<LicenceForm>({ required: true })
const { t } = useT()
const choices = <T extends string>(values: readonly T[], key: string) => values.map(value => ({ value, label: t(`${key}.${value}`) }))
const bases = computed(() => choices(FEE_BASES, 'productions.licences.basis'))
const recordings = computed(() => choices(RECORDING, 'productions.licences.recording'))
const measures = computed(() => choices(ROYALTY_MEASURES, 'productions.licences.measure'))
const flat = computed(() => form.value.feeBasis === 'flat' || form.value.feeBasis === 'per-performance')
const royalty = computed(() => form.value.feeBasis === 'royalty' || form.value.feeBasis === 'royalty-with-minimum')
</script>

<template>
  <FieldGroup :title="t('productions.licences.terms')">
    <UFormField
      name="reference"
      :label="t('productions.licences.reference')"
    >
      <UInput
        v-model="form.reference"
        maxlength="60"
      />
    </UFormField>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        name="performancesLicensed"
        :label="t('productions.licences.performances')"
      >
        <FieldNumber
          v-model="form.performancesLicensed"
          :min="1"
        />
      </UFormField>
      <UFormField
        name="capacityLimit"
        :label="t('productions.licences.capacity')"
      >
        <FieldNumber
          v-model="form.capacityLimit"
          :min="1"
        />
      </UFormField>
      <UFormField
        name="licensedFrom"
        :label="t('productions.licences.from')"
      >
        <FieldDate v-model="form.licensedFrom" />
      </UFormField>
      <UFormField
        name="licensedTo"
        :label="t('productions.licences.to')"
      >
        <FieldDate
          v-model="form.licensedTo"
          :min="form.licensedFrom || undefined"
        />
      </UFormField>
    </div>
    <UFormField
      name="recording"
      :label="t('productions.licences.recording-label')"
    >
      <USelect
        v-model="form.recording"
        :items="recordings"
      />
    </UFormField>
    <UFormField
      name="restrictions"
      :label="t('productions.licences.restrictions')"
      :help="t('productions.licences.restrictions-help')"
    >
      <UTextarea
        v-model="form.restrictions"
        maxlength="2000"
        autoresize
      />
    </UFormField>
    <UFormField
      name="billingWording"
      :label="t('productions.licences.billing')"
      :help="t('productions.licences.billing-help')"
    >
      <UTextarea
        v-model="form.billingWording"
        maxlength="500"
        autoresize
      />
    </UFormField>
    <UFormField
      name="billingNote"
      :label="t('productions.licences.billing-note')"
    >
      <UInput
        v-model="form.billingNote"
        maxlength="500"
      />
    </UFormField>
  </FieldGroup>
  <FieldGroup :title="t('productions.licences.fee')">
    <UFormField
      name="feeBasis"
      :label="t('productions.licences.basis-label')"
    >
      <USelect
        v-model="form.feeBasis"
        :items="bases"
      />
    </UFormField>
    <UFormField
      v-if="flat"
      name="flatMinor"
      :label="t(form.feeBasis === 'flat' ? 'productions.licences.flat' : 'productions.licences.per-performance')"
    >
      <FieldMoney
        v-model="form.flatMinor"
        :currency="currency"
      />
    </UFormField>
    <div
      v-if="royalty"
      class="grid gap-4 sm:grid-cols-2"
    >
      <UFormField
        name="royaltyBp"
        :label="t('productions.licences.royalty')"
      >
        <FieldNumber
          v-model="form.royaltyPercent"
          :min="0.01"
          :max="50"
          :step="0.01"
        />
      </UFormField>
      <UFormField
        name="royaltyMeasure"
        :label="t('productions.licences.measure-label')"
      >
        <USelect
          v-model="form.royaltyMeasure"
          :items="measures"
        />
      </UFormField>
      <UFormField
        v-if="form.feeBasis === 'royalty-with-minimum'"
        name="minimumMinor"
        :label="t('productions.licences.minimum')"
      >
        <FieldMoney
          v-model="form.minimumMinor"
          :currency="currency"
        />
      </UFormField>
    </div>
  </FieldGroup>
</template>
