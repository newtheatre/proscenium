<!-- One request in the Requests queue (SP-25): when, where and for whom, its badges, the booker's
     record and the note, then Mark as asked, Confirm and Decline, or why someone else decides it. -->
<script setup lang="ts">
export interface RequestRow {
  id: string
  bookableName: string
  external: boolean
  startsAt: number
  endsAt: number
  title: string
  notes: string | null
  attendees: number | null
  purpose: string
  tier: number
  productionTitle: string | null
  bookedForName: string
  requestedAt: number
  asked: boolean
  urgent: boolean
  seriesId: string | null
  replaces: boolean
  bumps: { title: string, bookedForName: string, startsAt: number, endsAt: number }[]
  clashes: number
  own: boolean
  plain: boolean
  record: { noShows: number, lateCancels: number }
  bookerFlag: 'suspended' | 'no-standing' | null
  dates: number
}

const props = defineProps<{ row: RequestRow }>()
const emit = defineEmits<{ 'decide': [verb: 'confirm' | 'decline'], 'mark-asked': [] }>()
const { t } = useT()
const dates = useDates()

const description = computed(() => [
  dates.range(props.row.startsAt, props.row.endsAt, 'dateTime'),
  props.row.bookableName,
  props.row.productionTitle ? `${props.row.purpose}: ${props.row.productionTitle}` : props.row.purpose,
  t('spaces.requests.by', { name: props.row.bookedForName }),
].join(' · '))
const recordLine = computed(() => props.row.record.noShows || props.row.record.lateCancels
  ? t('spaces.requests.record', { noShows: props.row.record.noShows, lateCancels: props.row.record.lateCancels })
  : t('spaces.requests.record-clean'))
</script>

<template>
  <RecordListItem
    :to="`/members/spaces/bookings/${row.id}`"
    :name="row.title"
    :description="description"
    :muted="row.own"
    align="start"
  >
    <template #below>
      <div class="mt-2 space-y-2 text-sm">
        <div class="flex flex-wrap gap-1">
          <UBadge
            v-if="row.urgent"
            color="warning"
            variant="subtle"
            :label="t('spaces.requests.urgent')"
          />
          <UBadge
            v-if="row.clashes"
            color="neutral"
            variant="subtle"
            :label="t('spaces.requests.clashes', { count: row.clashes })"
          />
          <UBadge
            v-if="row.external"
            color="neutral"
            variant="subtle"
            :label="row.asked ? t('spaces.requests.asked') : t('spaces.requests.external')"
          />
          <UBadge
            v-if="row.replaces"
            color="neutral"
            variant="subtle"
            :label="t('spaces.requests.replaces')"
          />
          <UBadge
            v-if="row.bumps.length"
            color="warning"
            variant="subtle"
            :label="t('spaces.requests.bumps', { count: row.bumps.length })"
          />
          <UBadge
            v-if="row.bookerFlag"
            color="warning"
            variant="subtle"
            :label="t(`spaces.requests.booker-${row.bookerFlag}`)"
          />
          <UBadge
            v-if="row.seriesId"
            color="neutral"
            variant="subtle"
            :label="t('spaces.requests.series-dates', { count: row.dates })"
          />
        </div>
        <p class="text-muted">
          {{ t('spaces.requests.waited', { when: dates.dateTime(row.requestedAt) }) }} · {{ recordLine }}
        </p>
        <p
          v-if="row.notes"
          class="whitespace-pre-line"
        >
          {{ row.notes }}
        </p>
        <p
          v-if="row.own"
          class="text-muted"
        >
          {{ t('spaces.requests.own') }}
        </p>
        <div
          v-else
          class="flex flex-wrap gap-2"
        >
          <UButton
            v-if="row.external && !row.asked"
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-send"
            :label="t('spaces.requests.mark-asked')"
            loading-auto
            @click="emit('mark-asked')"
          />
          <UButton
            size="sm"
            variant="soft"
            icon="i-lucide-check"
            :label="t('spaces.requests.confirm')"
            :aria-label="t('spaces.requests.confirm-named', { title: row.title })"
            loading-auto
            @click="emit('decide', 'confirm')"
          />
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-x"
            :label="t('spaces.requests.decline')"
            :aria-label="t('spaces.requests.decline-named', { title: row.title })"
            @click="emit('decide', 'decline')"
          />
        </div>
      </div>
    </template>
  </RecordListItem>
</template>
