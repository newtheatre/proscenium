<!-- PROTOTYPE variant C, "One list": a figures strip, then one table of every comp, cut by tabs
     (needs you, your requests, given, not given) and filtered by performance and by how it was given. -->
<script setup lang="ts">
import type { CompEntry, CompsScreen } from '../../composables/useComps'

const props = defineProps<{ data: CompsScreen, yours: CompEntry[], closed: CompEntry[], busy: string | null }>()
const emit = defineEmits<{ act: [r: CompEntry, verb: 'approve' | 'decline' | 'withdraw'] }>()
const { dateTime } = useDates()
const { ticketsFor, how } = useCompWords()
const route = useRoute()
const router = useRouter()

const sum = (rs: CompEntry[]) => rs.reduce((s, r) => s + r.quantity, 0)
const comingGiven = computed(() => props.data.given.filter(r => r.startsAt >= props.data.now))
const tabs = computed(() => [
  { value: 'needs-you', label: 'Needs you', badge: props.data.waiting.length || undefined, icon: 'i-lucide-hand' },
  { value: 'yours', label: 'Your requests', badge: props.yours.length || undefined, icon: 'i-lucide-hourglass' },
  { value: 'given', label: 'Given', badge: props.data.given.length || undefined, icon: 'i-lucide-gift' },
  { value: 'not-given', label: 'Not given', badge: props.closed.length || undefined, icon: 'i-lucide-circle-slash' },
])
const tab = computed({
  get: () => (route.query.tab as string | undefined) ?? (props.data.waiting.length ? 'needs-you' : 'given'),
  set: v => void router.replace({ query: { ...route.query, tab: v } }),
})
const performance = ref('coming')
const by = ref<'any' | 'asked' | 'booking'>('any')
const performanceItems = computed(() => {
  const seen = new Map<string, CompEntry>()
  for (const r of [...props.data.waiting, ...props.yours, ...props.data.given, ...props.closed]) if (!seen.has(r.performanceId)) seen.set(r.performanceId, r)
  return [
    { value: 'coming', label: 'Performances coming up' },
    { value: 'earlier', label: 'Earlier performances' },
    { value: 'all', label: 'All performances' },
    ...[...seen.values()].sort((a, b) => a.startsAt - b.startsAt).map(r => ({ value: r.performanceId, label: `${r.show}, ${dateTime(r.startsAt)}` })),
  ]
})
const source = computed(() => ({ 'needs-you': props.data.waiting, 'yours': props.yours, 'given': props.data.given, 'not-given': props.closed }[tab.value] ?? []))
const rows = computed(() => source.value
  .filter((r) => {
    const p = performance.value
    if (p === 'coming') return r.startsAt >= props.data.now
    if (p === 'earlier') return r.startsAt < props.data.now
    return p === 'all' || r.performanceId === p
  })
  .filter(r => by.value === 'any' || r.route === by.value)
  .sort((a, b) => a.startsAt - b.startsAt))
const facts = computed(() => [
  { label: 'Waiting for you', value: props.data.waiting.length, strong: true },
  { label: 'Given, coming up', value: sum(comingGiven.value) },
  { label: 'Made free at the desk', value: sum(comingGiven.value.filter(r => r.route === 'booking')) },
  { label: 'Limit each performance', value: props.data.cap ?? 'None' },
])
const columns = computed(() => [
  { id: 'performance', header: 'Performance' },
  { id: 'tickets', header: 'Tickets' },
  { accessorKey: 'forName', header: 'For' },
  { accessorKey: 'reason', header: 'Why' },
  { id: 'how', header: tab.value === 'given' ? 'How' : 'Asked by' },
  ...(tab.value === 'needs-you' || tab.value === 'yours' || tab.value === 'not-given' ? [{ id: 'act', header: '', meta: { class: { td: 'text-right' } } }] : []),
])
</script>

<template>
  <div class="space-y-4">
    <FactStrip
      :facts="facts"
      framed
      row
    />
    <TabStrip>
      <UTabs
        v-model="tab"
        :items="tabs"
        :content="false"
        variant="link"
        :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
      />
    </TabStrip>
    <div class="flex flex-wrap items-center gap-3">
      <USelect
        v-model="performance"
        :items="performanceItems"
        aria-label="Performance"
        class="w-64 max-w-full"
      />
      <UFieldGroup>
        <UButton
          v-for="o in [{ v: 'any', l: 'Any way' }, { v: 'asked', l: 'Asked for' }, { v: 'booking', l: 'At the desk' }] as const"
          :key="o.v"
          :label="o.l"
          :color="by === o.v ? 'primary' : 'neutral'"
          :variant="by === o.v ? 'soft' : 'outline'"
          size="sm"
          @click="by = o.v"
        />
      </UFieldGroup>
      <span class="ms-auto text-sm tabular-nums text-muted">{{ sum(rows) }} tickets in {{ rows.length }} {{ rows.length === 1 ? 'request' : 'requests' }}</span>
    </div>
    <p
      v-if="!rows.length"
      class="rounded-lg border border-dashed border-default p-6 text-center text-sm text-muted"
    >
      Nothing here for these performances.
    </p>
    <TableOrList
      v-else
      :rows="rows"
      :columns="columns"
      label="Complimentary tickets"
      :row-key="r => r.id"
    >
      <template #item="{ row: r }">
        <RecordListItem
          :icon="r.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
          :name="ticketsFor(r)"
          :description="[`${r.show}, ${dateTime(r.startsAt)}`, r.reason, how(r)].join(' · ')"
          align="start"
        >
          <span
            v-if="tab === 'needs-you'"
            class="flex gap-2"
          >
            <UButton
              size="sm"
              label="Approve"
              @click="emit('act', r, 'approve')"
            />
            <UButton
              size="sm"
              variant="outline"
              color="neutral"
              label="Decline"
              @click="emit('act', r, 'decline')"
            />
          </span>
          <StatusBadge
            v-else-if="tab !== 'given'"
            :tone="COMP_TONES[r.state]"
            :label="r.state === 'requested' ? 'Waiting' : r.state === 'declined' ? 'Declined' : 'Withdrawn'"
          />
        </RecordListItem>
      </template>
      <template #performance-cell="{ row }">
        <span class="block font-medium text-highlighted">{{ row.original.show }}</span>
        <span class="block text-muted">{{ dateTime(row.original.startsAt) }}</span>
      </template>
      <template #tickets-cell="{ row }">
        <span class="block tabular-nums">{{ row.original.quantity }} {{ row.original.quantity === 1 ? 'ticket' : 'tickets' }}</span>
        <span class="block text-muted">{{ row.original.reservation ? `Booking ${row.original.reservation}` : row.original.band }}</span>
      </template>
      <template #forName-cell="{ row }">
        <span class="block">{{ row.original.forName }}</span>
        <span
          v-if="row.original.company"
          class="block text-muted"
        >{{ row.original.company }}<template v-if="row.original.companyUsed !== undefined">, {{ row.original.companyUsed }} of {{ row.original.companyAllowance }} used</template></span>
      </template>
      <template #how-cell="{ row }">
        <span class="inline-flex items-center gap-1.5">
          <UIcon
            :name="row.original.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
            class="size-4 shrink-0 text-muted"
          />
          <span class="text-pretty">{{ tab === 'given' ? how(row.original) : row.original.requestedBy }}</span>
        </span>
      </template>
      <template #act-cell="{ row }">
        <span
          v-if="tab === 'needs-you'"
          class="inline-flex gap-2"
        >
          <UButton
            size="sm"
            label="Approve"
            :disabled="busy === row.original.id"
            @click="emit('act', row.original, 'approve')"
          />
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            label="Decline"
            :disabled="busy === row.original.id"
            @click="emit('act', row.original, 'decline')"
          />
        </span>
        <span
          v-else
          class="inline-flex items-center gap-2"
        >
          <StatusBadge
            :tone="COMP_TONES[row.original.state]"
            :label="row.original.state === 'requested' ? 'Waiting' : row.original.state === 'declined' ? 'Declined' : 'Withdrawn'"
          />
          <UButton
            v-if="row.original.state === 'requested'"
            size="sm"
            variant="outline"
            color="neutral"
            label="Withdraw"
            @click="emit('act', row.original, 'withdraw')"
          />
        </span>
      </template>
    </TableOrList>
  </div>
</template>
