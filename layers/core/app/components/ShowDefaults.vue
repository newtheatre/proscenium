<!-- The show's defaults on the Add performance and Add a run windows (run presets, Matt 2026-11-17).
     Most performances keep them, so they are summed up on one line and the fields to change them sit
     behind it. Each field shows greyed the value it will take; a value typed in is for this
     performance or run only. Running time includes the intervals. -->
<script setup lang="ts">
import type { ShowDefaultValues, ShowOverrides } from '../utils/show-defaults'

const props = defineProps<{
  defaults: ShowDefaultValues
  /** For a run: no label, and "this run" in the wording. */
  run?: boolean
  /** A drop-in has opening hours instead: no running time, doors or intervals (C-62). */
  dropIn?: boolean
  /** Whether anything here sells tickets. When nothing does, every performance is booked elsewhere. */
  sellsHere: boolean
}>()
const model = defineModel<ShowOverrides>({ required: true })
const { t } = useT()

/** A fresh set of overrides: everything at the show's defaults. */
const changed = computed(() => {
  const m = model.value
  return m.runningMinutes !== null || m.doorsBeforeMinutes !== null || m.intervalCount !== null || m.intervalMinutes !== null
    || m.capacity !== null || !!m.label.trim() || m.bookedElsewhere
})
const open = ref(changed.value)

const running = computed(() => model.value.runningMinutes ?? props.defaults.runningMinutes)
const intervals = computed(() => model.value.intervalCount ?? props.defaults.intervalCount)
const each = computed(() => model.value.intervalMinutes ?? props.defaults.intervalMinutes)
const doors = computed(() => model.value.doorsBeforeMinutes ?? props.defaults.doorsBeforeMinutes)
const seats = computed(() => model.value.capacity ?? props.defaults.capacity)
// The production's own link holds unless this one gives another; with nothing selling here, it is always booked elsewhere.
const locked = computed(() => !props.sellsHere || !!props.defaults.externalBookingUrl)
const elsewhere = computed(() => locked.value || model.value.bookedElsewhere)
const elsewhereHelp = computed(() => !props.sellsHere
  ? t('core.show-defaults.elsewhere.nothing-sells')
  : props.defaults.externalBookingUrl
    ? t('core.show-defaults.elsewhere.production')
    : t('core.show-defaults.elsewhere.help'))

const summary = computed(() => [
  ...(props.dropIn ? [] : [minutesInWords(running.value)]),
  ...(props.dropIn ? [] : [intervals.value ? t('core.show-defaults.summary.intervals', { count: intervals.value, each: minutesInWords(each.value) }) : t('core.show-defaults.summary.no-interval')]),
  ...(props.dropIn ? [] : [t('core.show-defaults.summary.doors', { time: minutesInWords(doors.value) })]),
  ...(seats.value !== null ? [t('core.show-defaults.summary.seats', { count: seats.value })] : []),
  ...(model.value.label.trim() ? [model.value.label.trim()] : []),
  ...(elsewhere.value ? [t('core.show-defaults.summary.elsewhere')] : []),
].join(' · '))
</script>

<template>
  <UCollapsible
    v-model:open="open"
    class="rounded-md border border-default"
  >
    <button
      type="button"
      class="flex w-full items-center gap-3 px-3 py-2 text-left"
    >
      <UIcon
        name="i-lucide-sliders-horizontal"
        class="size-4 shrink-0 text-muted"
      />
      <span class="min-w-0 flex-1">
        <span class="block text-sm font-medium">{{ t('core.show-defaults.title') }}</span>
        <span class="block text-sm text-muted">{{ summary }}</span>
      </span>
      <span class="shrink-0 text-sm text-muted max-sm:hidden">{{ open ? t('core.show-defaults.hide') : run ? t('core.show-defaults.change-run') : t('core.show-defaults.change-one') }}</span>
      <UIcon
        :name="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        class="size-4 shrink-0 text-muted"
      />
    </button>
    <template #content>
      <div class="space-y-4 border-t border-default p-3">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            v-if="!dropIn"
            :label="t('core.show-defaults.running')"
            name="runningMinutes"
          >
            <MinutesInput
              v-model="model.runningMinutes"
              :placeholder="defaults.runningMinutes"
              :min="1"
              :label="t('core.show-defaults.running')"
            />
          </UFormField>
          <UFormField
            v-if="!dropIn"
            :label="t('core.show-defaults.doors')"
            name="doorsBeforeMinutes"
          >
            <MinutesInput
              v-model="model.doorsBeforeMinutes"
              :placeholder="defaults.doorsBeforeMinutes"
              :max="180"
              :label="t('core.show-defaults.doors')"
            />
          </UFormField>
          <UFormField
            v-if="!dropIn"
            :label="t('core.show-defaults.intervals')"
            name="intervalCount"
          >
            <FieldNumber
              v-model="model.intervalCount"
              :placeholder="String(defaults.intervalCount)"
              :min="0"
              :max="10"
            />
          </UFormField>
          <UFormField
            v-if="!dropIn"
            :label="t('core.show-defaults.each-interval')"
            name="intervalMinutes"
          >
            <MinutesInput
              v-model="model.intervalMinutes"
              :placeholder="defaults.intervalMinutes"
              :max="120"
              :label="t('core.show-defaults.each-interval')"
            />
          </UFormField>
          <UFormField
            :label="t('core.show-defaults.capacity')"
            name="capacity"
          >
            <FieldNumber
              v-model="model.capacity"
              :placeholder="defaults.capacity === null ? undefined : String(defaults.capacity)"
              :min="0"
            />
          </UFormField>
          <UFormField
            v-if="!run"
            :label="t('core.show-defaults.label')"
            name="label"
            :help="t('core.show-defaults.label.help')"
          >
            <UInput
              v-model="model.label"
              :placeholder="t('core.show-defaults.label.placeholder')"
              maxlength="40"
            />
          </UFormField>
          <UCheckbox
            :model-value="elsewhere"
            :disabled="locked"
            :label="t('core.show-defaults.booked-elsewhere')"
            :description="elsewhereHelp"
            class="sm:col-span-1"
            @update:model-value="model.bookedElsewhere = !!$event"
          />
        </div>
        <UFormField
          v-if="elsewhere"
          :label="t('core.show-defaults.booking-link')"
          name="externalBookingUrl"
          :required="!defaults.externalBookingUrl && sellsHere"
        >
          <UInput
            v-model="model.externalBookingUrl"
            type="url"
            :placeholder="defaults.externalBookingUrl ?? 'https://'"
          />
        </UFormField>
      </div>
    </template>
  </UCollapsible>
</template>
