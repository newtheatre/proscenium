<!-- Every complimentary ticket given that this person may see, asked for or made free on a booking at
     the desk, for the performances coming up, earlier ones, or one performance with its limit. The
     choice lives in the address (`?performance=`). -->
<script setup lang="ts">
import type { CompEntry } from '../composables/useComps'

const props = defineProps<{ given: CompEntry[], cap: number | null, now: number }>()
const { t } = useT()
const { dateTime } = useDates()
const route = useRoute()
const router = useRouter()

const COMING = 'coming'
const EARLIER = 'earlier'
const choice = computed({
  get: () => (route.query.performance as string | undefined) ?? COMING,
  set: (v: string) => void router.replace({ query: { ...route.query, performance: v === COMING ? undefined : v } }),
})
const performances = computed(() => {
  const seen = new Map<string, CompEntry>()
  for (const r of props.given) if (!seen.has(r.performanceId)) seen.set(r.performanceId, r)
  return [...seen.values()].sort((a, b) => a.startsAt - b.startsAt)
})
const items = computed(() => [
  { value: COMING, label: t('box-office.comps.given.coming') },
  { value: EARLIER, label: t('box-office.comps.given.earlier') },
  ...performances.value.map(p => ({ value: p.performanceId, label: `${p.show}, ${dateTime(p.startsAt)}` })),
])
// Coming up soonest first; earlier ones latest first; one performance newest given first.
const rows = computed(() => {
  const c = choice.value
  if (c === COMING) return props.given.filter(r => r.startsAt >= props.now).sort((a, b) => a.startsAt - b.startsAt || b.createdAt - a.createdAt)
  if (c === EARLIER) return props.given.filter(r => r.startsAt < props.now).sort((a, b) => b.startsAt - a.startsAt || b.createdAt - a.createdAt)
  return props.given.filter(r => r.performanceId === c).sort((a, b) => b.createdAt - a.createdAt)
})
const one = computed(() => ![COMING, EARLIER].includes(choice.value))
const total = computed(() => rows.value.reduce((sum, r) => sum + r.quantity, 0))
const facts = computed(() => {
  const atDesk = rows.value.filter(r => r.route === 'booking').reduce((sum, r) => sum + r.quantity, 0)
  if (!one.value) {
    return [
      { label: t('box-office.comps.given.tickets'), value: total.value, strong: true },
      { label: t('box-office.comps.given.performances'), value: new Set(rows.value.map(r => r.performanceId)).size },
      { label: t('box-office.comps.given.at-desk'), value: atDesk },
    ]
  }
  return [
    { label: t('box-office.comps.given.tickets'), value: total.value, strong: true },
    { label: t('box-office.comps.given.limit'), value: props.cap === null ? t('box-office.comps.given.no-limit') : props.cap },
    ...(props.cap === null ? [] : [{ label: t('box-office.comps.given.left'), value: Math.max(0, props.cap - total.value) }]),
    { label: t('box-office.comps.given.at-desk'), value: atDesk },
  ]
})

const { ticketsFor, how } = useCompWords()
const columns = computed(() => [
  ...(one.value ? [] : [{ id: 'performance', header: t('box-office.comps.given.performance') }]),
  { id: 'tickets', header: t('box-office.comps.given.tickets-heading') },
  { accessorKey: 'forName', header: t('box-office.comps.given.for') },
  { accessorKey: 'reason', header: t('box-office.comps.given.why') },
  { id: 'how', header: t('box-office.comps.given.how') },
])
const to = (r: CompEntry) => r.openable && r.orderId ? `/console/box-office/orders/${encodeURIComponent(r.orderId)}` : ''
</script>

<template>
  <PageSection
    :title="t('box-office.comps.given.title')"
    :description="t('box-office.comps.given.description')"
  >
    <template #actions>
      <USelect
        v-model="choice"
        :items="items"
        :aria-label="t('box-office.comps.given.show')"
        class="w-64 max-w-full"
      />
    </template>
    <FactStrip
      v-if="rows.length || one"
      :facts="facts"
      row
    />
    <p
      v-if="!rows.length"
      class="text-sm text-muted"
    >
      {{ t(choice === EARLIER ? 'box-office.comps.given.none-earlier' : 'box-office.comps.given.none') }}
    </p>
    <TableOrList
      v-else
      :rows="rows"
      :columns="columns"
      :label="t('box-office.comps.given.title')"
      :row-key="r => r.id"
      :to="r => to(r)"
      flush
    >
      <template #item="{ row: r }">
        <RecordListItem
          :icon="r.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
          :to="to(r) || undefined"
          :name="ticketsFor(r)"
          :description="[one ? null : `${r.show}, ${dateTime(r.startsAt)}`, r.reason, how(r)].filter(Boolean).join(' · ')"
          align="start"
        />
      </template>
      <template #performance-cell="{ row }">
        <span class="block font-medium text-highlighted">{{ row.original.show }}</span>
        <span class="block text-muted">{{ dateTime(row.original.startsAt) }}</span>
      </template>
      <template #tickets-cell="{ row }">
        <span class="block">{{ t('box-office.upcoming.tickets', { count: row.original.quantity }) }}</span>
        <span class="block text-muted">{{ row.original.band }}</span>
      </template>
      <template #how-cell="{ row }">
        <span class="inline-flex items-center gap-1.5">
          <UIcon
            :name="row.original.route === 'booking' ? 'i-lucide-store' : 'i-lucide-gift'"
            class="size-4 shrink-0 text-muted"
          />
          <span class="text-pretty">{{ how(row.original) }}</span>
        </span>
      </template>
    </TableOrList>
  </PageSection>
</template>
