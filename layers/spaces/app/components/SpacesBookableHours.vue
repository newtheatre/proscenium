<!-- A bookable's week of opening hours (SP-09), in the theatre's order: each day a list of spans, with
     a day copied to the weekdays or the whole week, or the room marked always open. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { parseTime } from '@internationalized/date'
import { copyDay, hoursOf, sameHours, weekOf, type StoredHours, type Week } from '../../shared/hours'

const props = defineProps<{ bookableId: string, alwaysOpen: boolean, hours: StoredHours[], weekStarts: 'monday' | 'sunday', archived: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()

const ORDER = computed(() => props.weekStarts === 'sunday' ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7])
const open = ref(false)
const days = ref<Week>({})
watch(() => [props.hours, props.alwaysOpen] as const, ([hours, always]) => {
  open.value = always
  days.value = weekOf(hours)
}, { immediate: true })
const changed = computed(() => open.value !== props.alwaysOpen || !sameHours(hoursOf(days.value), props.hours))
const dayName = (day: number) => t(`spaces.weekdays.${day}`)

const addSpan = (day: number) => days.value[day]!.push({ opensAt: '09:00', closesAt: '17:00' }) // not-policy: a new opening's starting times
const removeSpan = (day: number, i: number) => days.value[day]!.splice(i, 1)
const copyItems = (day: number): DropdownMenuItem[][] => [[
  { label: t('spaces.hours.copy-weekdays'), onSelect: () => { days.value = copyDay(days.value, day, [1, 2, 3, 4, 5]) } },
  { label: t('spaces.hours.copy-all'), onSelect: () => { days.value = copyDay(days.value, day, [1, 2, 3, 4, 5, 6, 7]) } },
]]
function timeOf(value: string) {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}
const clockOf = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:MM

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function save() {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookables/${props.bookableId}/hours`, { method: 'PUT', body: { alwaysOpen: open.value, hours: hoursOf(days.value) } })
    toast.add({ title: t('spaces.hours.saved'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <div class="max-w-2xl space-y-4">
    <RefusalNotice :refusal="refusal" />
    <UCheckbox
      v-model="open"
      :label="t('spaces.hours.always-open')"
      :description="t('spaces.hours.always-open-help')"
    />
    <template v-if="!open">
      <RecordList :label="t('spaces.hours.week')">
        <RecordListItem
          v-for="day in ORDER"
          :key="day"
          :name="dayName(day)"
          :description="days[day]?.length ? undefined : t('spaces.hours.closed')"
          align="start"
        >
          <template #below>
            <div
              v-for="(span, i) in days[day]"
              :key="i"
              class="mt-2 flex flex-wrap items-center gap-2"
            >
              <UInputTime
                :model-value="timeOf(span.opensAt)"
                :hour-cycle="24"
                :aria-label="t('spaces.hours.opens', { day: dayName(day) })"
                @update:model-value="span.opensAt = clockOf($event)"
              />
              <span class="text-sm text-muted">{{ t('spaces.hours.to') }}</span>
              <UInputTime
                :model-value="timeOf(span.closesAt)"
                :hour-cycle="24"
                :aria-label="t('spaces.hours.closes', { day: dayName(day) })"
                @update:model-value="span.closesAt = clockOf($event)"
              />
              <IconButton
                icon="i-lucide-x"
                size="sm"
                :label="t('spaces.hours.remove', { day: dayName(day) })"
                @click="removeSpan(day, i)"
              />
            </div>
          </template>
          <div class="flex gap-1">
            <UButton
              color="neutral"
              variant="ghost"
              size="sm"
              icon="i-lucide-plus"
              :label="t('spaces.hours.add')"
              :aria-label="t('spaces.hours.add-to', { day: dayName(day) })"
              @click="addSpan(day)"
            />
            <UDropdownMenu :items="copyItems(day)">
              <IconButton
                icon="i-lucide-copy"
                size="sm"
                :label="t('spaces.hours.copy', { day: dayName(day) })"
              />
            </UDropdownMenu>
          </div>
        </RecordListItem>
      </RecordList>
      <p class="text-sm text-muted">
        {{ t('spaces.hours.midnight') }}
      </p>
    </template>
    <UButton
      :label="t('spaces.save')"
      :disabled="!changed || archived"
      loading-auto
      @click="save"
    />
  </div>
</template>
