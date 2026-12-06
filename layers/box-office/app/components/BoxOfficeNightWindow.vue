<!-- When one night sells and its limits (performance set-up): on and off sale, tickets a booking,
     how long a basket is held and when unpaid reservations are released, each showing the theatre's
     value until given its own. Part of the set-up's one form, saved by its one Save. -->
<script setup lang="ts">
export interface NightLimits { maxPerOrder: number | null, holdMinutes: number | null, releaseMinutes: number | null }
export type NightWindow = { onSaleAt: number | null, offSaleAt: number | null } & NightLimits

defineProps<{ defaults: NightLimits }>()
const form = defineModel<NightWindow>({ required: true })
const { t } = useT()
</script>

<template>
  <PageSection
    :title="t('box-office.setup.window.title')"
    :description="t('box-office.setup.window.description')"
  >
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :label="t('box-office.setup.window.on-sale')"
        :help="t('box-office.setup.window.on-sale-help')"
      >
        <FieldDateTime v-model="form.onSaleAt" />
      </UFormField>
      <UFormField
        :label="t('box-office.setup.window.off-sale')"
        :help="t('box-office.setup.window.off-sale-help')"
      >
        <FieldDateTime v-model="form.offSaleAt" />
      </UFormField>
    </div>
    <div class="grid gap-4 sm:grid-cols-3">
      <UFormField :label="t('box-office.setup.window.max-per-order')">
        <DefaultedNumber
          v-model="form.maxPerOrder"
          :fallback="defaults.maxPerOrder"
          :min="1"
          :max="500"
          :label="t('box-office.setup.window.max-per-order')"
        />
      </UFormField>
      <UFormField :label="t('box-office.setup.window.hold')">
        <DefaultedMinutes
          v-model="form.holdMinutes"
          :fallback="defaults.holdMinutes"
          :min="1"
          :max="60"
          :label="t('box-office.setup.window.hold')"
        />
      </UFormField>
      <UFormField
        :label="t('box-office.setup.window.release')"
        :help="form.releaseMinutes === null && defaults.releaseMinutes === null ? t('box-office.setup.window.release-none') : t('box-office.setup.window.release-help')"
      >
        <DefaultedMinutes
          v-model="form.releaseMinutes"
          :fallback="defaults.releaseMinutes"
          :min="0"
          :max="1440"
          :label="t('box-office.setup.window.release')"
        />
      </UFormField>
    </div>
  </PageSection>
</template>
