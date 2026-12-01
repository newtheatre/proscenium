<!-- The licensing export (BAR-44): a button that asks for the days, starting from those given, and
     downloads the CSV file for them. -->
<script setup lang="ts">
const props = defineProps<{ days: { start: string, end: string } }>()
const { t } = useT()
const chosen = ref<{ start: string, end: string } | null>(null)
const href = computed(() => chosen.value?.start && chosen.value.end ? `/api/bar/age-checks/export?from=${chosen.value.start}&to=${chosen.value.end}` : undefined)
</script>

<template>
  <UButton
    icon="i-lucide-download"
    color="neutral"
    variant="outline"
    :label="t('bar.screens.age-checks.export')"
    @click="chosen = { ...props.days }"
  />
  <UModal
    :open="!!chosen"
    :title="t('bar.screens.age-checks.export')"
    :description="t('bar.screens.age-checks.export-help')"
    @update:open="v => { if (!v) chosen = null }"
  >
    <template #body>
      <UFormField
        v-if="chosen"
        :label="t('bar.screens.age-checks.days-filter')"
        required
      >
        <FieldDateRange v-model="chosen" />
      </UFormField>
    </template>
    <template #footer>
      <UButton
        :href="href"
        :disabled="!href"
        external
        download
        icon="i-lucide-download"
        :label="t('bar.screens.age-checks.export-download')"
        @click="chosen = null"
      />
    </template>
  </UModal>
</template>
