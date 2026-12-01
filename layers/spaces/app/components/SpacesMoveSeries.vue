<!-- Moving the dates of a series to another time or room (SP-21, rule R6): from this date on, or every
     date to come. Each date keeps its day and is checked as one booking; a refused date is left out
     and keeps its own time. Dates needing a decision keep their times until it is made. -->
<script setup lang="ts">
import { parseTime } from '@internationalized/date'
import { watchDebounced } from '@vueuse/core'
import type { SeriesDate } from './SpacesSeriesDates.vue'

interface Moving { id: string, seriesId: string | null, bookableId: string, purposeId: string, startsAt: number, endsAt: number }
interface Option { id: string, name: string, venueName: string | null, kind: 'space' | 'resource', purposes: string[] }
interface Checked { occurrences: SeriesDate[], needsDecision: boolean }

const props = defineProps<{ booking: Moving, fromHere: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [result: { changed: number, requested: number }] }>()

const { t } = useT()
const dates = useDates()
const { $api } = useNuxtApp()

const MINUTES_IN_DAY = 1440 // not-policy: a day
const options = ref<Option[]>([])
const form = reactive({ bookableId: '', start: '', end: '' })
const leftOut = ref<string[]>([])
const checked = ref<Checked | null>(null)
const checking = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useFormRef('formEl')

const clock = (ms: number) => dates.toLocal(ms).slice(11) // not-policy: the time part of "2027-09-01T19:30"
watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  checked.value = null
  leftOut.value = []
  Object.assign(form, { bookableId: props.booking.bookableId, start: clock(props.booking.startsAt), end: clock(props.booking.endsAt) })
  if (!options.value.length) options.value = (await $api<{ bookables: Option[] }>('/api/spaces/bookings/options')).bookables
}, { immediate: true })

const rooms = computed(() => options.value.filter(b => b.purposes.includes(props.booking.purposeId) || b.id === props.booking.bookableId)
  .map(b => ({ value: b.id, label: b.venueName && b.kind === 'space' ? `${b.name} (${b.venueName})` : b.name })))

function timeOf(value: string) {
  try { return value ? parseTime(value) : undefined }
  catch { return undefined }
}
const clockOf = (value: unknown) => value ? String(value).slice(0, 5) : '' // not-policy: HH:MM
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) // not-policy: HH:MM
const body = computed(() => {
  if (!form.bookableId || !form.start || !form.end) return null
  const length = (minutesOf(form.end) - minutesOf(form.start) + MINUTES_IN_DAY) % MINUTES_IN_DAY || MINUTES_IN_DAY
  return { from: props.fromHere ? props.booking.id : null, bookableId: form.bookableId, startsLocal: form.start, lengthMinutes: length }
})

watchDebounced(body, async (b) => {
  if (!b || !open.value) {
    checked.value = null
    return
  }
  checking.value = true
  refusal.value = null
  try {
    checked.value = await $api<Checked>(`/api/spaces/series/${props.booking.seriesId}/change/check`, { method: 'POST', body: { ...b, leaveOut: [] } })
    const known = new Set(checked.value.occurrences.map(o => o.date))
    leftOut.value = leftOut.value.filter(d => known.has(d))
  }
  catch (e) {
    checked.value = null
    refusal.value = toRefusal(e)
  }
  finally { checking.value = false }
}, { debounce: 400, deep: true, immediate: true }) // not-policy: a pause in typing

const counts = computed(() => {
  const all = checked.value?.occurrences ?? []
  const kept = all.filter(o => !leftOut.value.includes(o.date))
  return { all: all.length, kept: kept.length, blocked: kept.filter(o => o.outcome === 'refused').length }
})
const verdict = computed(() => {
  if (!checked.value) return null
  const { blocked, kept } = counts.value
  if (blocked) return { color: 'error' as const, icon: 'i-lucide-circle-x', title: t('spaces.move-series.blocked', { count: blocked }), description: t('spaces.move-series.blocked-help') }
  if (!kept) return { color: 'error' as const, icon: 'i-lucide-circle-x', title: t('spaces.move-series.none'), description: undefined }
  if (checked.value.needsDecision) return { color: 'warning' as const, icon: 'i-lucide-hourglass', title: t('spaces.move-series.will-request'), description: undefined }
  return { color: 'success' as const, icon: 'i-lucide-circle-check', title: t('spaces.move-series.will-move'), description: undefined }
})
const ready = computed(() => !!body.value && !!checked.value && !counts.value.blocked && counts.value.kept > 0)

async function save() {
  if (!body.value) return
  refusal.value = null
  try {
    const result = await $api<{ changed: number, requested: number }>(`/api/spaces/series/${props.booking.seriesId}/change`, { method: 'POST', body: { ...body.value, leaveOut: leftOut.value } })
    open.value = false
    emit('changed', result)
  }
  catch (e) { refusal.value = toRefusal(e) }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(fromHere ? 'spaces.booking-page.change-later' : 'spaces.booking-page.change-all')"
    :description="t('spaces.move-series.description')"
  >
    <template #body>
      <UForm
        id="spaces-move-series"
        ref="formEl"
        :state="form"
        :validate="() => needs({ bookableId: form.bookableId, start: form.start, end: form.end })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <UFormField
          :label="t('spaces.book.room')"
          name="bookableId"
          required
        >
          <USelect
            v-model="form.bookableId"
            :items="rooms"
            class="min-w-64"
          />
        </UFormField>
        <div class="flex flex-wrap items-end gap-4">
          <UFormField
            :label="t('spaces.book.from')"
            name="start"
            required
          >
            <UInputTime
              :model-value="timeOf(form.start)"
              :hour-cycle="24"
              @update:model-value="form.start = clockOf($event)"
            />
          </UFormField>
          <UFormField
            :label="t('spaces.book.to')"
            name="end"
            required
          >
            <UInputTime
              :model-value="timeOf(form.end)"
              :hour-cycle="24"
              @update:model-value="form.end = clockOf($event)"
            />
          </UFormField>
        </div>
        <div
          aria-live="polite"
          class="space-y-2"
        >
          <UAlert
            v-if="verdict"
            :color="verdict.color"
            variant="subtle"
            :icon="checking ? 'i-lucide-loader-circle' : verdict.icon"
            :title="verdict.title"
            :description="verdict.description"
          />
          <SpacesSeriesDates
            v-if="checked"
            v-model:left-out="leftOut"
            :occurrences="checked.occurrences"
          />
        </div>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-move-series"
        :loading="formEl?.loading"
        :disabled="!ready"
        :label="t(checked?.needsDecision ? 'spaces.move-series.send-request' : 'spaces.move-series.move', { n: counts.kept, m: counts.all })"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('spaces.book.cancel')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
