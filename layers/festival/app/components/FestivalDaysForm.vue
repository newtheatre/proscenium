<!-- C2's Days section (FE-01): the season's dates as square checkboxes; a chosen day takes a label,
     the grid's top and foot and a one-line note. A foot at or before the top is after midnight. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import { clockOf, datesFrom, LIMITS, minutesOf } from '../../shared/festival'
import type { FestivalView } from '../../shared/festival'

const props = defineProps<{ festival: FestivalView, disabled?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { dayNamed } = useDates()
const { refusal, send } = useFestivalSave(() => props.festival.id, () => emit('saved'))
const daysForm = useFormRef('daysForm')

interface Row { operatingDay: string, on: boolean, label: string, from: string, until: string, note: string }
const rows = ref<Row[]>([])
// The grid help is said once, on the first day ticked, rather than repeated on every day.
const firstOn = computed(() => rows.value.find(r => r.on))
const asTime = (clock: string) => clock ? parseTime(clock) : undefined
const asClock = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:mm
watch(() => props.festival, (f) => {
  const saved = new Map(f.days.map(d => [d.operatingDay, d]))
  rows.value = datesFrom(f.season.startsOn, f.season.endsOn).map((operatingDay) => {
    const d = saved.get(operatingDay)
    return { operatingDay, on: !!d, label: d?.label ?? '', from: clockOf(d?.gridFrom ?? null), until: clockOf(d?.gridUntil ?? null), note: d?.note ?? '' }
  })
}, { immediate: true })

function body() {
  return {
    days: rows.value.filter(r => r.on).map((r) => {
      const gridFrom = minutesOf(r.from)
      return { operatingDay: r.operatingDay, label: r.label || null, gridFrom, gridUntil: minutesOf(r.until, gridFrom), note: r.note || null }
    }),
  }
}

async function submit() {
  await send('/days', 'PUT', body(), t('festival.days.saved'))
}
</script>

<template>
  <UForm
    ref="daysForm"
    class="space-y-4"
    :state="{ rows }"
    novalidate
    @submit="submit"
  >
    <RefusalNotice :refusal="refusal" />
    <ul class="divide-y divide-default">
      <li
        v-for="row in rows"
        :key="row.operatingDay"
        class="space-y-3 py-3"
      >
        <UCheckbox
          v-model="row.on"
          :label="dayNamed(row.operatingDay)"
          :disabled="disabled"
        />
        <div
          v-if="row.on"
          class="grid gap-3 ps-7 sm:grid-cols-2 lg:grid-cols-4"
        >
          <UFormField :label="t('festival.days.label')">
            <UInput
              v-model="row.label"
              :maxlength="LIMITS.dayLabel"
              :placeholder="t('festival.days.label-placeholder')"
              :disabled="disabled"
            />
          </UFormField>
          <UFormField
            :label="t('festival.days.from')"
            :help="row === firstOn ? t('festival.days.from-help') : undefined"
          >
            <UInputTime
              :model-value="asTime(row.from)"
              :hour-cycle="24"
              :disabled="disabled"
              @update:model-value="v => row.from = asClock(v)"
            />
          </UFormField>
          <UFormField
            :label="t('festival.days.until')"
            :help="row === firstOn ? t('festival.days.until-help') : undefined"
          >
            <UInputTime
              :model-value="asTime(row.until)"
              :hour-cycle="24"
              :disabled="disabled"
              @update:model-value="v => row.until = asClock(v)"
            />
          </UFormField>
          <UFormField :label="t('festival.days.note')">
            <UInput
              v-model="row.note"
              :maxlength="LIMITS.dayNote"
              :placeholder="t('festival.days.note-placeholder')"
              :disabled="disabled"
            />
          </UFormField>
        </div>
      </li>
    </ul>
    <UButton
      v-if="!disabled"
      type="submit"
      :loading="daysForm?.loading"
      :label="t('festival.days.save')"
      color="neutral"
      variant="outline"
    />
  </UForm>
</template>
