<!-- A booking, leading with what it is for: the production, when, where (with the venue's page and
     "Add to calendar"), when latecomers are let in, the tickets and the total, then what to show. A confirmed booking shows each
     ticket's code to be scanned at the door, after one code for the whole booking when it has several; a reservation shows the box office code, which finds it
     at the desk to be paid for. A booking fee, and anything paid for beside the tickets such as a gift, has its own line
     and counts in the total. Used on Your booking, the confirmation screen and after booking. -->
<script setup lang="ts">
import type { BookingView } from '../utils/booking'

const props = defineProps<{
  booking: BookingView
  /** A reservation's box office code, where the screen has just been given it. Otherwise the reference is shown to be scanned, which the desk finds as well. */
  deskCode?: string | null
  /** Where the booking is managed, offered beside Add to calendar on the screen that has just made it. */
  manageTo?: string
}>()
const { t } = useT()
const { dateTime } = useDates()
const { money } = await useMoney()

const show = computed(() => props.booking.show ?? null)
const lines = computed(() => groupedBookingLines(props.booking.lines))
const extras = computed(() => props.booking.extras ?? [])
const totalMinor = computed(() => props.booking.totalMinor + extras.value.reduce((sum, e) => sum + e.amountMinor, 0))
const free = computed(() => props.booking.state === 'confirmed' && props.booking.totalMinor === 0)
const reserved = computed(() => props.booking.state === 'reserved' || props.booking.state === 'awaiting_payment')
const tickets = computed(() => props.booking.state === 'confirmed' ? props.booking.tickets ?? [] : [])
// With the whole total still to pay, the total's own row says so, and the amount is said once.
const allDue = computed(() => lines.value.length > 0 && props.booking.amountDueMinor > 0 && props.booking.amountDueMinor === props.booking.totalMinor)
const price = (amountMinor: number) => amountMinor === 0 ? t('box-office.manage.free-price') : money(amountMinor, props.booking.currency)
const badge = computed(() => free.value ? t('box-office.manage.state.free') : t(`box-office.manage.state.${props.booking.state}`))

function addToCalendar() {
  if (!show.value) return
  const when = dateTime(show.value.startsAt)
  const description = t('box-office.booking.calendar-description', { reference: props.booking.reference, when })
  const file = calendarFile([bookingEvent(show.value, props.booking.reference, window.location.href, description)], 'Box office')
  saveTextFile(file, `${props.booking.reference}.ics`, 'text/calendar;charset=utf-8')
}
</script>

<template>
  <div class="space-y-6">
    <section
      v-if="show"
      class="space-y-1"
    >
      <h2 class="text-xl font-semibold text-highlighted [overflow-wrap:anywhere]">
        {{ show.title }}
      </h2>
      <p class="text-lg">
        {{ dateTime(show.startsAt) }}
      </p>
      <p class="text-muted">
        {{ show.venue }}<template v-if="show.address">
          <br>{{ show.address }}
        </template>
      </p>
      <LatecomersNote
        v-if="show.latecomers && !show.cancelled"
        :rule="show.latecomers"
        rules
        class="pt-1"
      />
      <UAlert
        v-if="show.cancelled"
        color="warning"
        variant="subtle"
        icon="i-lucide-calendar-x"
        :title="t('box-office.booking.cancelled')"
      />
      <div
        v-if="!show.cancelled || manageTo"
        class="flex flex-wrap gap-2 pt-2"
      >
        <UButton
          v-if="manageTo"
          :to="manageTo"
          variant="outline"
          color="neutral"
          icon="i-lucide-ticket"
          :label="t('box-office.manage.open')"
        />
        <UButton
          v-if="!show.cancelled"
          variant="outline"
          color="neutral"
          icon="i-lucide-calendar-plus"
          :label="t('box-office.booking.add-to-calendar')"
          @click="addToCalendar"
        />
        <UButton
          v-if="show.venueSlug && !show.cancelled"
          :to="`/venues/${show.venueSlug}`"
          variant="ghost"
          color="neutral"
          icon="i-lucide-map-pin"
          :label="t('box-office.booking.venue')"
        />
      </div>
    </section>

    <section class="space-y-2">
      <div class="flex flex-wrap items-center gap-2">
        <p class="text-lg">
          {{ t('box-office.basket.reference', { reference: booking.reference }) }}
        </p>
        <UBadge
          color="neutral"
          variant="subtle"
          :label="badge"
        />
      </div>
      <ul
        v-if="lines.length"
        class="divide-y divide-default"
      >
        <li
          v-for="line in lines"
          :key="line.label"
          class="flex justify-between gap-4 py-2"
        >
          <span>{{ ticketsLine(t, line.count, line.label) }}</span>
          <span class="tabular-nums">{{ price(line.amountMinor) }}</span>
        </li>
        <li
          v-if="booking.bookingFeeMinor"
          class="flex justify-between gap-4 py-2"
        >
          <span>{{ t('box-office.basket.booking-fee') }}</span>
          <span class="tabular-nums">{{ money(booking.bookingFeeMinor, booking.currency) }}</span>
        </li>
        <li
          v-for="extra in extras"
          :key="`extra ${extra.label}`"
          class="flex justify-between gap-4 py-2"
        >
          <span>{{ extra.label }}</span>
          <span class="tabular-nums">{{ money(extra.amountMinor, booking.currency) }}</span>
        </li>
        <li class="flex justify-between gap-4 py-2 font-semibold">
          <span>{{ allDue ? t('box-office.manage.total-due') : t('box-office.basket.total') }}</span>
          <span class="tabular-nums">{{ price(totalMinor) }}</span>
        </li>
      </ul>
      <p
        v-if="booking.amountDueMinor > 0 && !allDue"
        class="font-semibold"
      >
        {{ t('box-office.manage.due', { amount: money(booking.amountDueMinor, booking.currency) }) }}
      </p>
    </section>

    <section
      v-if="reserved && booking.lines.length"
      class="space-y-3"
    >
      <h2 class="text-lg font-semibold">
        {{ t('box-office.booking.desk.title') }}
      </h2>
      <p
        v-if="deskCode"
        class="text-lg"
      >
        {{ t('box-office.basket.desk-code', { code: deskCode }) }}
      </p>
      <BoxOfficeTicketCode
        class="max-w-sm"
        :value="deskCode || booking.reference"
        :title="t(deskCode ? 'box-office.basket.desk-code-qr' : 'box-office.booking.desk.reference-qr')"
        :number="deskCode || booking.reference"
      />
      <p class="text-sm text-muted">
        {{ t('box-office.basket.done.reserved.note') }}
      </p>
    </section>

    <section
      v-if="tickets.length"
      class="space-y-3"
    >
      <h2 class="text-lg font-semibold">
        {{ t('box-office.booking.tickets.title') }}
      </h2>
      <p class="text-sm text-muted">
        {{ t('box-office.booking.tickets.help') }}
      </p>
      <BoxOfficeTicketCode
        v-if="tickets.length > 1"
        class="max-w-sm"
        :value="booking.reference"
        :title="t('box-office.booking.tickets.everyone')"
        :number="booking.reference"
      />
      <ul class="grid gap-4 sm:grid-cols-2">
        <li
          v-for="(ticket, i) in tickets"
          :key="ticket.lineId"
        >
          <BoxOfficeTicketCode
            :value="ticket.doorCode"
            :title="t('box-office.booking.tickets.which', { n: i + 1, of: tickets.length })"
            :number="ticket.number"
            :note="ticket.admitted ? t('box-office.booking.tickets.admitted') : undefined"
          />
        </li>
      </ul>
    </section>
  </div>
</template>
