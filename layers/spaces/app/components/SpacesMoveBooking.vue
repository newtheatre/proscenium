<!-- Moving a booking to another time or room (SP-19, rules X2 and X3), in a dialog on the booking's
     page. The same live check as Book a room, leaving the booking's own time out; a move that needs
     a decision is sent as a request and the booking keeps its time until then. -->
<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import type { BookingLink } from '../../shared/booking-link'
import { spanOf } from '../../shared/when'
import type { BookingCheck, Verdict } from './SpacesCheckVerdict.vue'

interface Moving { id: string, bookableId: string, purposeId: string, startsAt: number, endsAt: number, links?: BookingLink[] }
interface Option { id: string, name: string, venueName: string | null, kind: 'space' | 'resource', external: boolean, override: boolean, purposes: string[] }

const props = defineProps<{ booking: Moving, own?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ moved: [result: { bookingId: string, state: string }] }>()

const { t } = useT()
const dates = useDates()
const { $api } = useNuxtApp()

const options = ref<Option[]>([])
const form = reactive({ bookableId: '', day: '', start: '', end: '', overrideReason: '' })
const check = ref<BookingCheck | null>(null)
const checking = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useFormRef('formEl')

const clock = (ms: number) => dates.toLocal(ms).slice(11) // not-policy: the time part of "2027-09-01T19:30"
watch(open, async (now) => {
  if (!now) return
  refusal.value = null
  check.value = null
  Object.assign(form, { bookableId: props.booking.bookableId, day: dates.toLocal(props.booking.startsAt).slice(0, 10), start: clock(props.booking.startsAt), end: clock(props.booking.endsAt), overrideReason: '' }) // not-policy: the date part
  if (!options.value.length) options.value = (await $api<{ bookables: Option[] }>('/api/spaces/bookings/options')).bookables
}, { immediate: true })

const rooms = computed(() => options.value.filter(b => b.purposes.includes(props.booking.purposeId) || b.id === props.booking.bookableId)
  .map(b => ({ value: b.id, label: b.venueName && b.kind === 'space' ? `${b.name} (${b.venueName})` : b.name })))
const room = computed(() => options.value.find(b => b.id === form.bookableId))

const span = computed(() => spanOf(form.day, form.start, form.end, dates.zone.value))
const unchanged = computed(() => !!span.value && form.bookableId === props.booking.bookableId && span.value.startsAt === props.booking.startsAt && span.value.endsAt === props.booking.endsAt)
const body = computed(() => span.value && form.bookableId && !unchanged.value ? { bookableId: form.bookableId, ...span.value, overrideReason: form.overrideReason.trim() || null } : null)

watchDebounced(body, async (b) => {
  if (!b || !open.value) {
    check.value = null
    return
  }
  checking.value = true
  try { check.value = await $api<BookingCheck>('/api/spaces/bookings/check', { method: 'POST', body: { ...b, purposeId: props.booking.purposeId, replaces: props.booking.id } }) }
  catch { check.value = null }
  finally { checking.value = false }
}, { debounce: 400, deep: true }) // not-policy: a pause in typing

const OVERRIDABLE = ['P5', 'P6', 'P7', 'P8', 'P9', 'B3']
const mayOverride = computed(() => !!room.value?.override && (form.overrideReason.length > 0 || (check.value?.outcome === 'refused' && OVERRIDABLE.includes(check.value.rule ?? ''))))
const verdict = computed<Verdict | null>(() => {
  const c = check.value
  if (!c) return null
  if (c.outcome === 'refused') return { color: 'error' as const, icon: 'i-lucide-circle-x', title: c.reason ?? t('spaces.book.refused'), description: c.remedy ?? undefined }
  if (c.outcome === 'request') return { color: 'warning' as const, icon: 'i-lucide-hourglass', title: c.bumps ? t('spaces.move.will-bump', { count: c.blockers.length }) : t('spaces.move.will-request'), description: undefined }
  return { color: 'success' as const, icon: 'i-lucide-circle-check', title: t('spaces.move.will-move'), description: undefined }
})
function takeNearest(n: { startsAt: number, endsAt: number }) {
  form.day = dates.toLocal(n.startsAt).slice(0, 10) // not-policy: the date part
  form.start = clock(n.startsAt)
  form.end = clock(n.endsAt)
}

// The button is never disabled: a move that changes nothing says so beside it, and one the check
// refuses goes to the server, whose refusal says why (as on Book a room).
async function save() {
  refusal.value = body.value ? null : { status: 0, code: 'spaces.move.unchanged', reason: t('spaces.move.unchanged'), remedy: t('spaces.move.unchanged-remedy') }
  if (!body.value) return
  try {
    const made = await $api<{ bookingId: string, state: string }>(`/api/spaces/bookings/${props.booking.id}/move`, { method: 'POST', body: body.value })
    open.value = false
    emit('moved', made)
  }
  catch (e) { refusal.value = toRefusal(e) }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('spaces.move.title')"
    :description="t('spaces.move.description')"
  >
    <template #body>
      <UForm
        id="spaces-move"
        ref="formEl"
        :state="form"
        :validate="() => needs({ bookableId: form.bookableId, day: form.day, start: form.start, end: form.end })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <SpacesBookingLinks
          :links="booking.links ?? []"
          :own="own"
          agreed-only
        />
        <UFormField
          :label="t('spaces.book.room')"
          name="bookableId"
          required
        >
          <USelectMenu
            v-model="form.bookableId"
            :items="rooms"
            value-key="value"
            class="min-w-64"
          />
        </UFormField>
        <SpacesWhenFields
          v-model:day="form.day"
          v-model:start="form.start"
          v-model:end="form.end"
          with-day
        />
        <SpacesCheckVerdict
          :verdict="verdict"
          :check="check"
          :checking="checking"
          @take="takeNearest"
        />
        <UFormField
          v-if="mayOverride"
          :label="t('spaces.book.override')"
          :help="t('spaces.book.override-help')"
        >
          <UTextarea
            v-model="form.overrideReason"
            :rows="2"
            :maxlength="300"
          />
        </UFormField>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-move"
        :loading="formEl?.loading"
        :label="check?.outcome === 'request' ? t('spaces.move.send-request') : t('spaces.move.move')"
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
