<!-- One room booking (spec part 5, "A booking"; SP-18): when and where, what for, its history, and
     what its booker may still do: change the details, cancel, or withdraw a request. Staff cancelling
     someone else's booking say why, and the booker is sent their note. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { BookingState } from '../../../../../shared/states'
import type { BookingLink } from '../../../../../shared/booking-link'
import type { DecideRow } from '../../../../components/SpacesDecideDialog.vue'

interface Brief { id: string, bookableName: string, startsAt: number, endsAt: number }
interface Booking {
  id: string
  bookableId: string
  purposeId: string
  bookableName: string
  purpose: string
  state: BookingState
  startsAt: number
  endsAt: number
  title: string
  notes: string | null
  attendees: number | null
  productionTitle: string | null
  bookedForName: string
  origin: { type: string, id: string } | null
  decisionNote: string | null
  closedReason: string | null
  lateCancel: boolean
  overrideReason: string | null
  seriesId: string | null
  noShow: boolean
  change: Brief | null
  replaces: Brief | null
  history: { kind: string, at: number, note: string | null, byBooker: boolean }[]
  links: BookingLink[]
}

const { t } = useT()
const dates = useDates()
const route = useRoute()
const { $api } = useNuxtApp()
const toast = useToast()
const { confirm } = useConfirm()
const id = computed(() => String(route.params.id))

const { data, status, error, refresh } = await useAPI<{ booking: Booking, own: boolean, manage: boolean, decide: boolean, bookerFlag: 'suspended' | 'no-standing' | null }>(() => `/api/spaces/bookings/${id.value}`, { key: `spaces:booking:${id.value}` })

const b = computed(() => data.value?.booking)
const live = computed(() => !!b.value && (b.value.state === 'confirmed' || b.value.state === 'requested') && b.value.endsAt > Date.now())
const elsewhere = computed(() => !!b.value?.origin && !data.value?.manage)
const TONE: Partial<Record<BookingState, 'success' | 'warning' | 'danger' | 'info' | 'neutral'>> = { confirmed: 'success', requested: 'warning', declined: 'danger', bumped: 'danger', completed: 'info' }

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const editing = ref(false)
const details = reactive({ title: '', attendees: null as number | null, notes: '' })
function startEdit() {
  if (!b.value) return
  Object.assign(details, { title: b.value.title, attendees: b.value.attendees, notes: b.value.notes ?? '' })
  refusal.value = null
  editing.value = true
}
async function saveDetails() {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookings/${id.value}`, { method: 'PATCH', body: { title: details.title.trim(), attendees: details.attendees, notes: details.notes.trim() || null } })
    editing.value = false
    toast.add({ title: t('spaces.booking-page.saved'), color: 'success' })
    await refresh()
  }
  catch (e) { refusal.value = toRefusal(e) }
}

const cancelling = ref(false)
const detailsEl = useFormRef('detailsEl')
const byStaff = computed(() => !data.value?.own)
// A booking held for something already agreed, such as a confirmed hire, says so before it goes.
const agreed = computed(() => (b.value?.links ?? []).filter(l => l.agreed).map(l => t('spaces.booking-page.linked-agreed-own', { what: l.what })))
async function cancel() {
  refusal.value = null
  if (byStaff.value) {
    cancellingSeries.value = null
    cancelling.value = true
    return
  }
  const consequence = [...agreed.value, t('spaces.booking-page.cancel-consequence')].join(' ')
  const ok = await confirm({ verb: t('spaces.booking-page.cancel'), thing: b.value!.title, consequence, button: t('spaces.booking-page.cancel-button') })
  if (!ok) return
  try {
    const { late } = await $api<{ late: boolean }>(`/api/spaces/bookings/${id.value}/cancel`, { method: 'POST', body: { note: null } })
    await cancelled(late)
  }
  catch (e) { refusal.value = toRefusal(e) }
}
async function cancelled(late: boolean) {
  toast.add({ title: t(late ? 'spaces.booking-page.cancelled-late' : 'spaces.booking-page.cancelled'), color: 'success' })
  await refresh()
}
async function withdraw() {
  refusal.value = null
  const ok = await confirm({ verb: t('spaces.booking-page.withdraw'), thing: b.value!.title, consequence: t('spaces.booking-page.withdraw-consequence'), button: t('spaces.booking-page.withdraw-button') })
  if (!ok) return
  try {
    await $api(`/api/spaces/bookings/${id.value}/withdraw`, { method: 'POST' })
    toast.add({ title: t('spaces.booking-page.withdrawn'), color: 'success' })
    await refresh()
  }
  catch (e) { refusal.value = toRefusal(e) }
}

// R6: the dates of a series from this one on, or all those not yet started.
const cancellingSeries = ref<{ id: string, from: string | null } | null>(null)
async function cancelSeries(fromHere: boolean) {
  refusal.value = null
  if (byStaff.value) {
    cancellingSeries.value = { id: b.value!.seriesId!, from: fromHere ? id.value : null }
    cancelling.value = true
    return
  }
  const ok = await confirm({
    verb: t(fromHere ? 'spaces.booking-page.cancel-later' : 'spaces.booking-page.cancel-all'),
    thing: b.value!.title,
    consequence: t('spaces.booking-page.cancel-series-consequence'),
    button: t('spaces.booking-page.cancel-series-button'),
  })
  if (!ok) return
  try {
    const { cancelled } = await $api<{ cancelled: number }>(`/api/spaces/series/${b.value!.seriesId}/cancel`, { method: 'POST', body: { from: fromHere ? id.value : null } })
    await cancelledDates(cancelled)
  }
  catch (e) { refusal.value = toRefusal(e) }
}
async function cancelledDates(count: number) {
  toast.add({ title: t('spaces.booking-page.cancelled-dates', { count }), color: 'success' })
  await refresh()
}

// X2 and X3: a confirmed booking not yet started may move, unless a change is already waiting.
const moving = ref(false)
const mayMove = computed(() => !!b.value && b.value.state === 'confirmed' && b.value.startsAt > Date.now() && !elsewhere.value && !b.value.change && (!!data.value?.own || !!data.value?.manage))
// R6: the dates of a series from this one on, or every one to come, to another time or room.
const movingSeries = ref<'later' | 'all' | null>(null)
const maySeriesMove = computed(() => !!b.value?.seriesId && ['confirmed', 'requested'].includes(b.value.state) && b.value.startsAt > Date.now() && !elsewhere.value && !b.value.change && (!!data.value?.own || !!data.value?.manage))
async function seriesMoved(result: { changed: number, requested: number }) {
  toast.add({ title: result.requested ? t('spaces.move.requested') : t('spaces.move-series.moved', { count: result.changed }), color: 'success' })
  await refresh()
}
async function moved(result: { bookingId: string, state: string }) {
  toast.add({ title: t(result.state === 'confirmed' ? 'spaces.move.moved' : 'spaces.move.requested'), color: 'success' })
  if (result.bookingId !== id.value) await navigateTo(`/members/spaces/bookings/${result.bookingId}`)
  else await refresh()
}

// A request decided where it is read, as on the list of requests, with what that list knows of it.
const deciding = ref<'confirm' | 'decline' | null>(null)
const decideRow = ref<DecideRow | null>(null)
const decideOpen = computed({ get: () => !!deciding.value, set: (v: boolean) => { if (!v) deciding.value = null } })
async function decideHere(verb: 'confirm' | 'decline') {
  const x = b.value!
  const all = (await $api<{ requests: (Omit<DecideRow, 'dates'>)[] }>('/api/spaces/requests').catch(() => ({ requests: [] }))).requests
  const listed = all.find(r => r.id === x.id)
  decideRow.value = listed
    ? { ...listed, dates: listed.seriesId ? all.filter(r => r.seriesId === listed.seriesId).length : 1 }
    : { id: x.id, title: x.title, external: false, seriesId: null, dates: 1, bookedForName: x.bookedForName, bumps: [] }
  deciding.value = verb
}

// X6: staff mark a no-show on a booking that has happened.
async function markNoShow(noShow: boolean) {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookings/${id.value}/no-show`, { method: 'POST', body: { noShow } })
    toast.add({ title: t(noShow ? 'spaces.booking-page.no-show-set' : 'spaces.booking-page.no-show-cleared'), color: 'success' })
    await refresh()
  }
  catch (e) { refusal.value = toRefusal(e) }
}

const moveItems = computed<DropdownMenuItem[]>(() => [
  ...(mayMove.value ? [{ label: t(b.value?.seriesId ? 'spaces.booking-page.change-this' : 'spaces.move.title'), icon: 'i-lucide-calendar-clock', onSelect: () => { moving.value = true } }] : []),
  ...(maySeriesMove.value
    ? [{ label: t('spaces.booking-page.change-later'), icon: 'i-lucide-calendar-range', onSelect: () => { movingSeries.value = 'later' } },
        { label: t('spaces.booking-page.change-all'), icon: 'i-lucide-calendar-sync', onSelect: () => { movingSeries.value = 'all' } }]
    : []),
])
const decides = computed(() => !!data.value?.decide && live.value)
const primary = computed(() => decides.value
  ? { label: t('spaces.requests.confirm'), icon: 'i-lucide-check' }
  : live.value && !elsewhere.value ? { label: t('spaces.booking-page.edit'), icon: 'i-lucide-pencil' } : undefined)
const onPrimary = () => decides.value ? decideHere('confirm') : startEdit()
const ownActions = computed<DropdownMenuItem[][]>(() => {
  if (b.value?.state === 'completed' && data.value?.manage) {
    return [[b.value.noShow
      ? { label: t('spaces.booking-page.clear-no-show'), icon: 'i-lucide-user-check', onSelect: () => markNoShow(false) }
      : { label: t('spaces.booking-page.mark-no-show'), icon: 'i-lucide-user-x', onSelect: () => markNoShow(true) }]]
  }
  if (!live.value || elsewhere.value || !b.value) return []
  const move = moveItems.value
  const one: DropdownMenuItem = b.value.state === 'requested'
    ? { label: t(b.value.seriesId ? 'spaces.booking-page.withdraw-this' : 'spaces.booking-page.withdraw'), icon: 'i-lucide-undo-2', color: 'error', onSelect: withdraw }
    : { label: t(b.value.seriesId ? 'spaces.booking-page.cancel-this' : 'spaces.booking-page.cancel'), icon: 'i-lucide-x', color: 'error', onSelect: cancel }
  if (!b.value.seriesId) return [move, [one]]
  return [move, [one,
    { label: t('spaces.booking-page.cancel-later'), icon: 'i-lucide-calendar-x', color: 'error', onSelect: () => cancelSeries(true) },
    { label: t('spaces.booking-page.cancel-all'), icon: 'i-lucide-calendar-x-2', color: 'error', onSelect: () => cancelSeries(false) }]]
})
const actions = computed<DropdownMenuItem[][]>(() => {
  const rest = ownActions.value
  if (!decides.value) return rest
  return [[{ label: t('spaces.requests.decline'), icon: 'i-lucide-x', onSelect: () => decideHere('decline') }, ...(elsewhere.value ? [] : [{ label: t('spaces.booking-page.edit'), icon: 'i-lucide-pencil', onSelect: startEdit }])], ...rest]
})
const summary = computed(() => {
  const x = b.value
  if (!x) return []
  return [
    { label: t('spaces.booking-page.when'), value: dates.range(x.startsAt, x.endsAt, 'dateTime') },
    { label: t('spaces.booking-page.where'), value: x.bookableName },
    { label: t('spaces.booking-page.purpose'), value: x.productionTitle ? `${x.purpose}: ${x.productionTitle}` : x.purpose },
    { label: t('spaces.booking-page.booked-for'), value: x.bookedForName },
    ...(x.attendees ? [{ label: t('spaces.booking-page.attendees'), value: String(x.attendees) }] : []),
    ...(x.seriesId ? [{ label: t('spaces.booking-page.series'), value: t('spaces.booking-page.series-yes') }] : []),
    ...(x.noShow ? [{ label: t('spaces.booking-page.no-show'), value: t('spaces.booking-page.no-show-yes') }] : []),
  ]
})
const tabs = computed(() => [{ id: 'details', label: t('spaces.booking-page.tabs.details') }, { id: 'history', label: t('spaces.booking-page.tabs.history') }])
const HISTORY_KINDS = ['requested', 'confirmed', 'declined', 'withdrawn', 'expired', 'changed', 'cancelled', 'bumped', 'completed', 'no-show-set', 'no-show-cleared', 'external-placed', 'reminder-sent']
</script>

<template>
  <div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <PageRecord
        v-if="b"
        :title="b.title"
        :status="{ label: t(`spaces.states.${b.state}`), tone: TONE[b.state] ?? 'neutral' }"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="spaces.booking"
        :record-id="b.id"
        :tabs="tabs"
        :trail="[{ label: t('spaces.mine.title'), to: '/members/spaces/bookings' }]"
        @primary="onPrimary"
      >
        <template #tab-details>
          <div class="space-y-4">
            <RefusalNotice :refusal="refusal" />
            <UAlert
              v-if="elsewhere"
              color="neutral"
              variant="subtle"
              icon="i-lucide-link"
              :title="t('spaces.booking-page.elsewhere')"
            />
            <UAlert
              v-if="data?.bookerFlag"
              color="warning"
              variant="subtle"
              icon="i-lucide-user-x"
              :title="t(`spaces.booking-page.booker-${data.bookerFlag}`)"
              :description="t('spaces.booking-page.booker-decide')"
            />
            <SpacesBookingLinks
              :links="b.links"
              :own="data?.own"
            />
            <UAlert
              v-if="b.change"
              color="warning"
              variant="subtle"
              icon="i-lucide-hourglass"
              :title="t('spaces.move.change-waiting', { when: dates.range(b.change.startsAt, b.change.endsAt, 'dateTime'), room: b.change.bookableName })"
              :actions="[{ label: t('spaces.move.see-change'), to: `/members/spaces/bookings/${b.change.id}`, color: 'neutral', variant: 'outline' }]"
            />
            <UAlert
              v-if="b.replaces && b.state === 'requested'"
              color="neutral"
              variant="subtle"
              icon="i-lucide-calendar-clock"
              :title="t('spaces.move.replaces', { when: dates.range(b.replaces.startsAt, b.replaces.endsAt, 'dateTime'), room: b.replaces.bookableName })"
              :actions="[{ label: t('spaces.move.see-booking'), to: `/members/spaces/bookings/${b.replaces.id}`, color: 'neutral', variant: 'outline' }]"
            />
            <UAlert
              v-if="b.decisionNote"
              color="neutral"
              variant="subtle"
              icon="i-lucide-message-square"
              :title="t('spaces.booking-page.decision-note')"
              :description="b.decisionNote"
            />
            <UAlert
              v-if="b.overrideReason"
              color="warning"
              variant="subtle"
              icon="i-lucide-shield-alert"
              :title="t('spaces.booking-page.override')"
              :description="b.overrideReason"
            />
            <PageSection :title="t('spaces.booking-page.notes')">
              <p
                v-if="b.notes"
                class="whitespace-pre-line text-sm"
              >
                {{ b.notes }}
              </p>
              <p
                v-else
                class="text-sm text-muted"
              >
                {{ t('spaces.booking-page.no-notes') }}
              </p>
            </PageSection>
          </div>
        </template>
        <template #tab-history>
          <RecordList :label="t('spaces.booking-page.tabs.history')">
            <RecordListItem
              v-for="(h, i) in b.history"
              :key="i"
              :name="HISTORY_KINDS.includes(h.kind) ? t(`spaces.history.${h.kind}`) : h.kind"
              :description="[dates.dateTime(h.at), h.note].filter(Boolean).join(' · ')"
            />
          </RecordList>
        </template>
      </PageRecord>
    </DataBoundary>

    <SpacesMoveBooking
      v-if="b"
      v-model:open="moving"
      :booking="b"
      :own="data?.own"
      @moved="moved"
    />
    <SpacesMoveSeries
      v-if="b?.seriesId"
      :open="!!movingSeries"
      :booking="b"
      :from-here="movingSeries === 'later'"
      @update:open="movingSeries = $event ? movingSeries : null"
      @changed="seriesMoved"
    />

    <UModal
      v-model:open="editing"
      :title="t('spaces.booking-page.edit')"
    >
      <template #body>
        <UForm
          id="spaces-booking-details"
          ref="detailsEl"
          :state="details"
          :validate="() => needs({ title: details.title })"
          class="space-y-4"
          novalidate
          @submit="saveDetails"
        >
          <UFormField
            :label="t('spaces.book.what')"
            name="title"
            required
          >
            <UInput
              v-model="details.title"
              :maxlength="120"
            />
          </UFormField>
          <UFormField :label="t('spaces.book.attendees')">
            <FieldNumber
              v-model="details.attendees"
              :min="1"
              :max="10000"
            />
          </UFormField>
          <UFormField :label="t('spaces.book.notes')">
            <UTextarea
              v-model="details.notes"
              :rows="3"
              :maxlength="1000"
            />
          </UFormField>
          <RefusalNotice :refusal="refusal" />
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="spaces-booking-details"
          :loading="detailsEl?.loading"
          :label="t('spaces.booking-page.save')"
        />
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('spaces.book.cancel')"
          @click="editing = false"
        />
      </template>
    </UModal>

    <SpacesDecideDialog
      v-model:open="decideOpen"
      :row="decideRow"
      :verb="deciding ?? 'confirm'"
      @decided="refresh()"
    />
    <SpacesCancelBooking
      v-if="b"
      v-model:open="cancelling"
      :booking="b"
      :series="cancellingSeries"
      @cancelled="cancelled"
      @cancelled-dates="cancelledDates"
    />
  </div>
</template>
