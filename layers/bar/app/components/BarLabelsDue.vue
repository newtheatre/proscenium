<!-- "Has the label changed?" on a delivery: each item on it whose label is due a fresh look, when it
     was last read, and Check label, before the delivery is received and after. -->
<script setup lang="ts">
export interface LabelDue { stockItemId: string, name: string, checkedAt: number | null }

defineProps<{ due: LabelDue[] }>()
const emit = defineEmits<{ check: [due: LabelDue] }>()
const { t } = useT()
const { dateTime } = useDates()
</script>

<template>
  <PageSection
    :title="t('bar.screens.deliveries.labels-due')"
    :description="t('bar.screens.deliveries.labels-due-help')"
  >
    <RecordList
      flush
      :label="t('bar.screens.deliveries.labels-due')"
    >
      <RecordListItem
        v-for="item in due"
        :key="item.stockItemId"
        :name="item.name"
        :description="item.checkedAt ? t('bar.screens.deliveries.last-checked', { when: dateTime(item.checkedAt) }) : t('bar.screens.deliveries.never-checked')"
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-clipboard-check"
          :label="t('bar.screens.product.check-label')"
          :aria-label="t('bar.screens.deliveries.check-label-of', { name: item.name })"
          @click="emit('check', item)"
        />
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
