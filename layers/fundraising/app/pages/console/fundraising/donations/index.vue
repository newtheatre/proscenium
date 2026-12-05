<!-- Donations (C2, FR-16, FR-17): gifts received, newest first, filtered and paged from the address,
     searched by reference or donor. Gifts still being paid for, or never paid, are a view of their own.
     Those who may record a gift that came by cheque or transfer do it from here. -->
<script setup lang="ts">
import { donationsList } from '../../../../../shared/lists'
import type { DonationLine } from '../../../../composables/useDonationText'

const ROUTE = '/api/fundraising/donations'
const { t } = useT()
const { day } = useDates()
const text = useDonationText()
const { data: options } = await useAPI<{ funds: { value: string, label: string }[], campaigns: { value: string, label: string }[], canRecord: boolean, canExport: boolean }>(`${ROUTE}/options`, { key: 'fundraising:donations:options' })
const recording = ref(false)

const label = (key: string) => t(`fundraising.donations.list.column.${key}`)
const named = (prefix: string, values: { value: string }[]) => values.map(o => ({ value: o.value, label: t(`${prefix}.${o.value}`) }))
const list = computed(() => {
  const f = donationsList.filters
  return {
    ...donationsList,
    filters: {
      fund: { ...f.fund, label: label('fund') },
      campaign: { ...f.campaign, label: t('fundraising.donations.list.filter.campaign') },
      state: { ...f.state, label: label('state'), options: named('fundraising.states', f.state.options) },
      channel: { ...f.channel, label: label('channel'), options: named('fundraising.channels', f.channel.options) },
      giftAid: { ...f.giftAid, label: label('giftAid'), options: named('fundraising.gift-aid.status', f.giftAid.options) },
      received: { ...f.received, label: label('received'), presets: named('fundraising.donations.list.received', f.received.presets) },
    },
    sorts: Object.fromEntries(Object.entries(donationsList.sorts).map(([key, s]) => [key, { ...s, label: label(key) }])),
    columns: Object.fromEntries(Object.entries(donationsList.columns).map(([key, c]) => [key, { ...c, label: label(key) }])),
    views: Object.fromEntries(Object.entries(donationsList.views).map(([key, v]) => [key, { ...v, label: t(`fundraising.donations.list.view.${key}`) }])),
  }
})
const filterOptions = computed(() => ({ fund: options.value?.funds ?? [], campaign: options.value?.campaigns ?? [] }))
</script>

<template>
  <PageList
    :title="t('fundraising.navigation.donations.label')"
    :route="ROUTE"
    :list="list"
    :filter-options="filterOptions"
    :row-label="(row: DonationLine) => text.name(row)"
    :row-to="(row: DonationLine) => `/console/fundraising/donations/${row.id}`"
    :export-route="`${ROUTE}/export`"
    :can-export="options?.canExport ?? false"
    :empty="{ title: t('fundraising.donations.empty'), description: t('fundraising.donations.empty-help'), icon: 'i-lucide-hand-heart' }"
  >
    <template #primary>
      <PageActions :actions="options?.canRecord ? [{ label: t('fundraising.record.title'), icon: 'i-lucide-plus', onSelect: () => { recording = true } }] : []" />
    </template>
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-2">
        <StatusBadge v-bind="text.state(row as DonationLine)" />
        <span>{{ text.line(row as DonationLine) }}</span>
      </span>
    </template>
    <template #cell-gift="{ row }">
      {{ text.name(row as DonationLine) }}
    </template>
    <template #cell-channel="{ row }">
      {{ t(`fundraising.channels.${(row as DonationLine).channel}`) }}
    </template>
    <template #cell-received="{ row }">
      {{ (row as DonationLine).receivedOn ? day((row as DonationLine).receivedOn!) : '' }}
    </template>
    <template #cell-amount="{ row }">
      <span class="tabular-nums">{{ text.money((row as DonationLine).amountMinor, (row as DonationLine).currency) }}</span>
      <span
        v-if="(row as DonationLine).refundedMinor"
        class="block text-sm text-muted"
      >{{ t('fundraising.donations.refunded-part', { amount: text.money((row as DonationLine).refundedMinor, (row as DonationLine).currency) }) }}</span>
    </template>
    <template #cell-giftAid="{ row }">
      {{ t(`fundraising.gift-aid.status.${(row as DonationLine).giftAid}`) }}
    </template>
    <template #cell-state="{ row }">
      <StatusBadge v-bind="text.state(row as DonationLine)" />
    </template>
    <FundraisingRecordDialog
      v-if="options?.canRecord"
      v-model:open="recording"
      @recorded="id => navigateTo(`/console/fundraising/donations/${id}`)"
    />
  </PageList>
</template>
