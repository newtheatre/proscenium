<!-- An order's tickets: alike ones counted together (the same seats, type, price and state, and each
     used at the door or not), with whether each has been used and what they came to. -->
<script setup lang="ts">
export interface OrderLine { id: string, kind: string, bandId: string | null, band: string | null, section?: string | null, ticketTypeId: string | null, ticketType: string | null, amountMinor: number, state: string, admittedAt: number | null, ticketState: string | null, requirementPending?: boolean, passEntry?: boolean }

const props = defineProps<{ lines: OrderLine[], currency: string }>()
const { t } = useT()
const { money } = await useMoney()

const tickets = computed(() => {
  const groups = new Map<string, { line: OrderLine, count: number }>()
  for (const l of props.lines.filter(l => l.kind === 'ticket')) {
    const pending = !!l.requirementPending && l.state === 'live'
    const key = [l.bandId, l.ticketTypeId, l.amountMinor, l.state, !!l.admittedAt, pending].join('|')
    const group = groups.get(key)
    if (group) group.count++
    else groups.set(key, { line: l, count: 1 })
  }
  return [...groups.values()]
})
const lineName = (l: OrderLine, count: number) => {
  const name = l.section ? t('box-office.order.line.title', { band: l.section, type: l.ticketType ?? '' }) : l.ticketType ?? ''
  return count > 1 ? t('box-office.order.line.times', { count, name }) : name
}
const lineStatus = (l: OrderLine) => l.state !== 'live'
  ? { tone: 'neutral' as const, label: t(`box-office.order.line.${l.state}`) }
  : l.admittedAt
    ? { tone: 'success' as const, label: t('box-office.order.line.admitted') }
    : null
const lineDetail = (l: OrderLine, count: number) => [
  count > 1 ? t('box-office.order.line.each', { price: money(l.amountMinor, props.currency) }) : null,
  l.requirementPending && l.state === 'live' ? t('box-office.order.line.pending') : null,
].filter(Boolean).join(' ') || undefined
</script>

<template>
  <PageSection :title="t('box-office.order.tickets')">
    <RecordList
      :label="t('box-office.order.tickets')"
      flush
    >
      <RecordListItem
        v-for="{ line, count } in tickets"
        :key="line.id"
        :name="lineName(line, count)"
        :description="lineDetail(line, count)"
        :muted="line.state !== 'live'"
      >
        <span class="flex items-center gap-2">
          <StatusBadge
            v-if="lineStatus(line)"
            :tone="lineStatus(line)!.tone"
            :label="lineStatus(line)!.label"
          />
          <span class="tabular-nums">{{ money(line.amountMinor * count, currency) }}</span>
        </span>
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
