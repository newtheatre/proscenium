<!-- The live door's find sheet: one box for whatever the buyer has instead of a code the camera reads
     (a ticket's code, a booking reference or their name), the bookings that match, and the paper list. -->
<script setup lang="ts">
import type { DoorRow } from '../composables/useBoxOfficeDoorWords'

defineProps<{
  performanceId: string
  /** The bookings that match what is typed; null before anything is. */
  found: DoorRow[] | null
  online: boolean
  /** When the device's copy of the door list was made, said while offline. */
  copyFrom: number | null
  /** The booking being let in, whose buttons wait. */
  admitting: string | null
  /** Whether Release unpaid no-shows is offered. */
  canRelease: boolean
  /** The till's address for a reservation, for someone who may open it. */
  tillTo: (reference: string) => string | undefined
  submit: () => Promise<void>
  admit: (row: DoorRow, count: number) => Promise<unknown>
  release: () => Promise<void>
}>()
const open = defineModel<boolean>('open', { required: true })
const query = defineModel<string>('query', { required: true })
const { t } = useT()
const { time } = useDates()
const { money } = await useMoney()
const nameOf = useDoorName()
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('box-office.live-door.find')"
    :ui="{ footer: 'flex-wrap' }"
  >
    <template #body>
      <div class="space-y-4">
        <UForm
          class="flex items-start gap-2"
          :state="{ query }"
          novalidate
          @submit="submit"
        >
          <UFormField
            :label="t('box-office.live-door.find-label')"
            :help="t('box-office.live-door.find-help')"
            class="grow"
          >
            <UInput
              v-model="query"
              size="xl"
              icon="i-lucide-search"
              autocomplete="off"
              autofocus
            />
          </UFormField>
          <!-- Enter does the same; a tablet's keyboard may have no key for it. Level with the box, under its label. -->
          <UButton
            type="submit"
            size="xl"
            class="mt-6"
            loading-auto
            :label="t('box-office.live-door.find-button')"
          />
        </UForm>
        <p
          v-if="!online"
          class="text-sm text-muted"
        >
          {{ copyFrom ? t('box-office.live-door.copy-from', { time: time(copyFrom) }) : t('box-office.live-door.no-copy') }}
        </p>
        <p
          v-if="found && !found.length"
          class="text-muted"
        >
          {{ t('box-office.live-door.find-none') }}
        </p>
        <RecordList
          v-else-if="found"
          :label="t('box-office.door.title')"
        >
          <RecordListItem
            v-for="row in found"
            :key="row.id"
            :name="nameOf(row)"
          >
            <template #description>
              <BoxOfficeAccessMark
                v-if="row.access"
                class="me-2"
              />
              <span
                v-if="row.unpaid"
                class="flex flex-wrap items-center gap-2"
              >
                <StatusBadge
                  tone="info"
                  :label="t('box-office.live-door.result.not_paid')"
                />
                {{ row.reference }} · {{ t('box-office.live-door.owed', { count: row.tickets, amount: money(row.unpaid.amountDueMinor, row.unpaid.currency) }) }}
              </span>
              <template v-else>
                {{ row.reference }} · {{ t('box-office.door.admitted', { admitted: row.admitted, tickets: row.tickets }) }}
              </template>
            </template>
            <UButton
              v-if="row.unpaid && tillTo(row.reference)"
              icon="i-lucide-hand-coins"
              color="neutral"
              variant="outline"
              size="lg"
              :to="tillTo(row.reference)"
              :label="t('box-office.live-door.send-to-till')"
              :aria-label="t('box-office.live-door.send-to-till-of', { reference: row.reference })"
            />
            <span
              v-else-if="row.unpaid"
              class="text-sm"
            >{{ t('box-office.live-door.pay-at-till') }}</span>
            <span
              v-else-if="row.admitted < row.tickets"
              class="flex gap-2"
            >
              <UButton
                color="neutral"
                variant="outline"
                size="lg"
                loading-auto
                :disabled="admitting === row.id"
                :label="t('box-office.door.admit-one')"
                :aria-label="t('box-office.door.admit-one-of', { reference: row.reference })"
                @click="admit(row, 1)"
              />
              <UButton
                v-if="row.tickets - row.admitted > 1"
                size="lg"
                loading-auto
                :disabled="admitting === row.id"
                :label="t('box-office.door.admit-all', { count: row.tickets - row.admitted })"
                :aria-label="t('box-office.door.admit-all-of', { count: row.tickets - row.admitted, reference: row.reference })"
                @click="admit(row, row.tickets - row.admitted)"
              />
            </span>
          </RecordListItem>
        </RecordList>
      </div>
    </template>
    <template #footer>
      <UButton
        v-if="canRelease"
        icon="i-lucide-clock-alert"
        color="neutral"
        variant="outline"
        size="lg"
        loading-auto
        :label="t('box-office.door.release.button')"
        @click="release"
      />
      <!-- The paper fallback, printed before the doors open. -->
      <UButton
        :to="`/live/door/${encodeURIComponent(performanceId)}/print`"
        icon="i-lucide-printer"
        color="neutral"
        variant="ghost"
        size="lg"
        :label="t('box-office.live-door.print')"
      />
    </template>
  </USlideover>
</template>
