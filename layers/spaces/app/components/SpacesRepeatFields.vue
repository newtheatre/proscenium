<!-- How a repeating booking repeats (spec part 3, R1 to R3): how often, on which weekdays, and when
     it ends, by a last date or a number of times. -->
<script setup lang="ts">
import type { Frequency } from '../../shared/series'

const frequency = defineModel<Frequency>('frequency', { required: true })
const weekdays = defineModel<string[]>('weekdays', { required: true })
const endBy = defineModel<'date' | 'count'>('endBy', { required: true })
const lastDate = defineModel<string>('lastDate', { required: true })
const count = defineModel<number | null>('count', { required: true })
const { t } = useT()

const weekdayItems = computed(() => [1, 2, 3, 4, 5, 6, 7].map(d => ({ value: String(d), label: t(`spaces.book.weekday.${d}`) })))
const frequencyItems = computed(() => (['daily', 'weekly', 'fortnightly', 'monthly-by-weekday'] as const).map(f => ({ value: f, label: t(`spaces.book.frequency.${f}`) })))
const endItems = computed(() => [{ value: 'date', label: t('spaces.book.end-by-date') }, { value: 'count', label: t('spaces.book.end-by-count') }])
const byWeekday = computed(() => frequency.value === 'weekly' || frequency.value === 'fortnightly')
</script>

<template>
  <div class="space-y-4 border-s border-default ps-4">
    <UFormField
      :label="t('spaces.book.frequency')"
      name="frequency"
    >
      <USelect
        v-model="frequency"
        :items="frequencyItems"
        class="min-w-64"
      />
    </UFormField>
    <UFormField
      v-if="byWeekday"
      :label="t('spaces.book.weekdays')"
      name="weekdays"
    >
      <UCheckboxGroup
        v-model="weekdays"
        :items="weekdayItems"
        orientation="horizontal"
      />
    </UFormField>
    <UFormField
      :label="t('spaces.book.ends')"
      name="endBy"
    >
      <URadioGroup
        v-model="endBy"
        :items="endItems"
        orientation="horizontal"
      />
    </UFormField>
    <UFormField
      v-if="endBy === 'date'"
      :label="t('spaces.book.last-date')"
      name="lastDate"
      required
    >
      <FieldDate v-model="lastDate" />
    </UFormField>
    <UFormField
      v-else
      :label="t('spaces.book.count')"
      name="count"
      required
    >
      <FieldNumber
        v-model="count"
        :min="2"
        :max="104"
      />
    </UFormField>
  </div>
</template>
