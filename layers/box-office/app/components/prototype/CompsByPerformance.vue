<!-- PROTOTYPE variant B, "By performance": every comp sits under the performance it is for, with how
     much of that performance's limit is used, so deciding a request shows what it would leave. -->
<script setup lang="ts">
import type { CompEntry, CompsScreen } from '../../composables/useComps'

const props = defineProps<{ data: CompsScreen, yours: CompEntry[], closed: CompEntry[], busy: string | null }>()
const emit = defineEmits<{ act: [r: CompEntry, verb: 'approve' | 'decline' | 'withdraw'], ask: [performanceId: string] }>()
const { dateTime } = useDates()
const { ticketsFor, how } = useCompWords()

interface Group { id: string, show: string, startsAt: number, waiting: CompEntry[], yours: CompEntry[], given: CompEntry[] }
const groups = computed(() => {
  const map = new Map<string, Group>()
  const add = (r: CompEntry, kind: 'waiting' | 'yours' | 'given') => {
    if (!map.has(r.performanceId)) map.set(r.performanceId, { id: r.performanceId, show: r.show, startsAt: r.startsAt, waiting: [], yours: [], given: [] })
    map.get(r.performanceId)![kind].push(r)
  }
  props.data.waiting.forEach(r => add(r, 'waiting'))
  props.yours.forEach(r => add(r, 'yours'))
  props.data.given.forEach(r => add(r, 'given'))
  return [...map.values()].sort((a, b) => a.startsAt - b.startsAt)
})
const coming = computed(() => groups.value.filter(g => g.startsAt >= props.data.now))
const earlier = computed(() => groups.value.filter(g => g.startsAt < props.data.now).reverse())
const showEarlier = ref(false)
const showClosed = ref(false)
const sum = (rs: CompEntry[]) => rs.reduce((s, r) => s + r.quantity, 0)
const tone = (g: Group) => {
  if (props.data.cap === null) return 'primary'
  const after = sum(g.given) + sum(g.waiting)
  return after > props.data.cap ? 'error' : after >= props.data.cap * 0.8 ? 'warning' : 'primary'
}
const desk = (r: CompEntry) => r.route === 'booking'
</script>

<template>
  <div class="space-y-6">
    <section
      v-for="g in coming"
      :key="g.id"
      class="rounded-lg border border-default"
      :aria-label="`${g.show}, ${dateTime(g.startsAt)}`"
    >
      <header class="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-default px-4 py-3">
        <div class="min-w-0 flex-1">
          <h2 class="font-semibold text-highlighted">
            {{ g.show }}
          </h2>
          <p class="text-sm text-muted">
            {{ dateTime(g.startsAt) }}
          </p>
        </div>
        <div
          v-if="data.cap !== null"
          class="order-last w-full sm:order-none sm:w-56"
        >
          <div class="mb-1 flex justify-between text-xs">
            <span class="text-muted">Given</span>
            <span class="font-medium tabular-nums text-highlighted">{{ sum(g.given) }} of {{ data.cap }}<span
              v-if="g.waiting.length"
              class="text-muted"
            > · {{ sum(g.waiting) }} asked</span></span>
          </div>
          <UProgress
            :model-value="Math.min(sum(g.given), data.cap)"
            :max="data.cap"
            :color="tone(g)"
            size="sm"
          />
        </div>
        <UButton
          size="sm"
          variant="outline"
          color="neutral"
          icon="i-lucide-plus"
          label="Ask"
          @click="emit('ask', g.id)"
        />
      </header>
      <ul class="divide-y divide-default">
        <li
          v-for="r in g.waiting"
          :key="r.id"
          class="flex flex-wrap items-start gap-3 bg-elevated/50 px-4 py-3"
        >
          <UIcon
            name="i-lucide-hand"
            class="mt-0.5 size-5 shrink-0 text-warning"
          />
          <div class="min-w-48 flex-1">
            <p class="font-medium text-highlighted">
              {{ ticketsFor(r) }}
            </p>
            <p class="text-sm text-muted">
              {{ [r.reservation ? `Booking ${r.reservation}` : r.band, r.reason, how(r)].join(' · ') }}<template v-if="r.company && r.companyAllowance !== null">
                · {{ r.companyUsed }} of {{ r.companyAllowance }} used by {{ r.company }}
              </template>
            </p>
          </div>
          <span class="flex w-full gap-2 ps-8 sm:w-auto sm:ps-0">
            <UButton
              size="sm"
              label="Approve and send"
              :disabled="busy === r.id"
              @click="emit('act', r, 'approve')"
            />
            <UButton
              size="sm"
              variant="outline"
              color="neutral"
              label="Decline"
              :disabled="busy === r.id"
              @click="emit('act', r, 'decline')"
            />
          </span>
        </li>
        <li
          v-for="r in g.yours"
          :key="r.id"
          class="flex flex-wrap items-start gap-3 px-4 py-3"
        >
          <UIcon
            name="i-lucide-hourglass"
            class="mt-0.5 size-5 shrink-0 text-info"
          />
          <div class="min-w-0 flex-1">
            <p class="font-medium text-highlighted">
              {{ ticketsFor(r) }}
            </p>
            <p class="text-sm text-muted">
              {{ [r.band, r.reason, 'Your request, waiting for someone else'].join(' · ') }}
            </p>
          </div>
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            label="Withdraw"
            @click="emit('act', r, 'withdraw')"
          />
        </li>
        <li
          v-for="r in g.given"
          :key="r.id"
        >
          <NuxtLink
            :to="`/console/box-office/orders/${r.orderId}`"
            class="flex items-start gap-3 px-4 py-2.5 hover:bg-elevated/50"
          >
            <UIcon
              :name="desk(r) ? 'i-lucide-store' : 'i-lucide-gift'"
              class="mt-0.5 size-5 shrink-0 text-muted"
            />
            <span class="min-w-0 flex-1">
              <span class="block text-default">{{ ticketsFor(r) }}</span>
              <span class="block text-sm text-muted">{{ [r.band, r.reason, how(r)].join(' · ') }}</span>
            </span>
            <UBadge
              v-if="desk(r)"
              color="neutral"
              variant="soft"
              size="sm"
              label="At the desk"
            />
          </NuxtLink>
        </li>
        <li
          v-if="!g.given.length && !g.waiting.length && !g.yours.length"
          class="px-4 py-3 text-sm text-muted"
        >
          None given yet.
        </li>
      </ul>
    </section>

    <CollapsibleDivider
      v-if="earlier.length"
      v-model:open="showEarlier"
      label="Earlier performances"
      :count="earlier.length"
    >
      <ul class="divide-y divide-default rounded-lg border border-default">
        <li
          v-for="g in earlier"
          :key="g.id"
          class="flex items-center gap-3 px-4 py-3"
        >
          <span class="min-w-0 flex-1">
            <span class="block font-medium text-highlighted">{{ g.show }}</span>
            <span class="block text-sm text-muted">{{ dateTime(g.startsAt) }}</span>
          </span>
          <span class="text-sm tabular-nums text-muted">{{ sum(g.given) }} given · {{ sum(g.given.filter(desk)) }} at the desk</span>
        </li>
      </ul>
    </CollapsibleDivider>

    <CollapsibleDivider
      v-if="closed.length"
      v-model:open="showClosed"
      label="Declined and withdrawn"
      :count="closed.length"
    >
      <RecordList label="Declined and withdrawn">
        <RecordListItem
          v-for="r in closed"
          :key="r.id"
          icon="i-lucide-gift"
          :name="ticketsFor(r)"
          :description="`${r.show}, ${dateTime(r.startsAt)} · ${how(r)}`"
          muted
        >
          <StatusBadge
            :tone="COMP_TONES[r.state]"
            :label="r.state === 'declined' ? 'Declined' : 'Withdrawn'"
          />
        </RecordListItem>
      </RecordList>
    </CollapsibleDivider>
  </div>
</template>
