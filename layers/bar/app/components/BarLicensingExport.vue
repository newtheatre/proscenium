<!-- The licensing export (BAR-44): a window that asks for the days, starting from those given, and
     downloads the CSV file for them. The page opens it from its actions. -->
<script setup lang="ts">
const props = defineProps<{ days: { start: string, end: string } }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const chosen = ref<{ start: string, end: string }>({ start: '', end: '' })
watch(open, (now) => {
  if (now) chosen.value = { ...props.days }
}, { immediate: true })
const href = computed(() => chosen.value.start && chosen.value.end ? `/api/bar/age-checks/export?from=${chosen.value.start}&to=${chosen.value.end}` : undefined)
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.screens.age-checks.export')"
    :description="t('bar.screens.age-checks.export-help')"
  >
    <template #body>
      <UFormField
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
        @click="open = false"
      />
    </template>
  </UModal>
</template>
