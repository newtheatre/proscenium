<!-- A sponsorship's terms (part 2, Sponsorships): its level, what it covers, the money and any
     support in kind, and the term. Fixed once agreed, so a renewal carries the next year's. -->
<script setup lang="ts">
import type { Sponsorship, SponsorshipOptions } from '../composables/useSponsorshipText'

interface Terms { levelTermId: string | undefined, covers: Sponsorship['covers'], seasonId: string | undefined, productionId: string | null, amountMinor: number | null, inKind: string, startsOn: string, endsOn: string }
defineProps<{ options: SponsorshipOptions | null | undefined, fixed: boolean }>()
const form = defineModel<Terms>({ required: true })
const { t } = useT()
const coverItems = computed(() => (['theatre', 'season', 'production'] as const).map(value => ({ value, label: t(`fundraising.sponsorship.covers.${value}`) })))
</script>

<template>
  <FieldGroup
    :title="t('fundraising.sponsorship.terms')"
    :description="fixed ? t('fundraising.sponsorship.terms-fixed') : undefined"
  >
    <UFormField
      name="levelTermId"
      :label="t('fundraising.sponsorship.level')"
    >
      <USelect
        v-model="form.levelTermId"
        :items="(options?.levels ?? []).map(l => ({ value: l.id, label: l.label }))"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      name="covers"
      :label="t('fundraising.sponsorship.covers-label')"
      required
    >
      <USelect
        v-model="form.covers"
        :items="coverItems"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      v-if="form.covers === 'season'"
      name="seasonId"
      :label="t('fundraising.sponsorship.covers.season')"
      required
    >
      <USelect
        v-model="form.seasonId"
        :items="(options?.seasons ?? []).map(s => ({ value: s.id, label: s.name }))"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      v-if="form.covers === 'production'"
      name="productionId"
      :label="t('fundraising.sponsorship.covers.production')"
      required
    >
      <FieldRecord
        v-model="form.productionId"
        record="core.production"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      name="amountMinor"
      :label="t('fundraising.sponsorship.amount')"
      :help="t('fundraising.sponsorship.amount-help')"
    >
      <FieldMoney
        v-model="form.amountMinor"
        :min="0"
        :disabled="fixed"
      />
    </UFormField>
    <UFormField
      name="inKind"
      :label="t('fundraising.sponsorship.in-kind')"
      :help="t('fundraising.sponsorship.in-kind-help')"
    >
      <UInput
        v-model="form.inKind"
        maxlength="200"
        :disabled="fixed"
      />
    </UFormField>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        name="startsOn"
        :label="t('fundraising.sponsorship.starts-on')"
        required
      >
        <FieldDate
          v-model="form.startsOn"
          :disabled="fixed"
        />
      </UFormField>
      <UFormField
        name="endsOn"
        :label="t('fundraising.sponsorship.ends-on')"
        required
      >
        <FieldDate
          v-model="form.endsOn"
          :disabled="fixed"
        />
      </UFormField>
    </div>
  </FieldGroup>
</template>
