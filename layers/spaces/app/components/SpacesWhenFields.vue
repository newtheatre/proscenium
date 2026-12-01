<!-- The day and the from and to times of a booking, as Book a room and the change dialogs ask them. An
     end at or before the start is read by the parent as past midnight. Without `day`, times only. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'

defineProps<{ withDay?: boolean }>()
const day = defineModel<string>('day', { default: '' })
const start = defineModel<string>('start', { required: true })
const end = defineModel<string>('end', { required: true })
const { t } = useT()

function timeOf(value: string) {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}
const clockOf = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:MM
</script>

<template>
  <div class="flex flex-wrap items-end gap-4">
    <UFormField
      v-if="withDay"
      :label="t('spaces.book.day')"
      name="day"
      required
    >
      <FieldDate v-model="day" />
    </UFormField>
    <UFormField
      :label="t('spaces.book.from')"
      name="start"
      required
    >
      <UInputTime
        :model-value="timeOf(start)"
        :hour-cycle="24"
        @update:model-value="start = clockOf($event)"
      />
    </UFormField>
    <UFormField
      :label="t('spaces.book.to')"
      name="end"
      required
    >
      <UInputTime
        :model-value="timeOf(end)"
        :hour-cycle="24"
        @update:model-value="end = clockOf($event)"
      />
    </UFormField>
  </div>
</template>
