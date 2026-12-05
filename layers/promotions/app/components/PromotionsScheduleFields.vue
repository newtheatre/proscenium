<!-- The days and times of the week a promotion runs, as windows; none runs it whenever its dates allow. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'

const schedule = defineModel<PromotionFormWindow[]>({ required: true })
const { t } = useT()
const WEEK = ['1', '2', '3', '4', '5', '6', '7'] // not-policy: the days of the week
const dayItems = computed(() => WEEK.map(d => ({ value: d, label: t(`promotions.day.${d}`) })))
// A new window starts as the evenings of the working week, the usual happy hour.
const addWindow = () => schedule.value.push({ days: ['1', '2', '3', '4', '5'], from: '17:00', until: '19:00' }) // not-policy: a first guess the form shows
function timeOf(value: string) {
  try {
    return value ? parseTime(value) : undefined
  }
  catch {
    return undefined
  }
}
const asTime = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:mm
</script>

<template>
  <UFormField
    :label="t('promotions.field.schedule')"
    :help="t('promotions.field.schedule-help')"
    name="schedule"
  >
    <div class="space-y-3">
      <div
        v-for="(w, i) in schedule"
        :key="i"
        class="space-y-2 rounded-md bg-elevated/50 p-3"
      >
        <UFormField
          :name="`schedule.${i}.days`"
          :label="t('promotions.field.schedule-days', { n: i + 1 })"
        >
          <UCheckboxGroup
            v-model="w.days"
            :items="dayItems"
            orientation="horizontal"
          />
        </UFormField>
        <div class="flex flex-wrap items-end gap-3">
          <UFormField
            :name="`schedule.${i}.times`"
            :label="t('promotions.field.schedule-from')"
          >
            <UInputTime
              :model-value="timeOf(w.from)"
              :hour-cycle="24"
              class="w-24"
              @update:model-value="w.from = asTime($event)"
            />
          </UFormField>
          <UFormField :label="t('promotions.field.schedule-until')">
            <UInputTime
              :model-value="timeOf(w.until)"
              :hour-cycle="24"
              class="w-24"
              @update:model-value="w.until = asTime($event)"
            />
          </UFormField>
          <IconButton
            icon="i-lucide-x"
            :label="t('promotions.field.schedule-remove', { n: i + 1 })"
            @click="schedule.splice(i, 1)"
          />
        </div>
      </div>
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-clock"
        :label="t('promotions.field.schedule-add')"
        @click="addWindow()"
      />
    </div>
  </UFormField>
</template>
