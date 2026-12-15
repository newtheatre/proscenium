<!-- One bar tab (S17): what it owes against its limit, who opened it and its state; its bar sales and its
     payment. An open tab can be written off with a reason, and a floating tab's limit raised, by someone
     who did not open it and does not hold it; that person is told why not and who can. A tab is paid at
     a bar till, so this page does not take payment. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

type State = 'open' | 'settling' | 'settled' | 'written_off' | 'joined'
interface Joined { id: string, name: string | null, state: State, closedAt: number | null }
interface Tab { id: string, kind: 'staff' | 'floating', name: string | null, state: State, outlet: string | null, totalMinor: number, limitMinor: number | null, openedBy: string | null, openedAt: number, closedAt: number | null, partId: string | null, reason: string | null, closedEmpty: boolean, joinedTo: Joined | null }
interface Sale { reference: string, at: number, totalMinor: number, state: string, selfServed: number, items: number }

const { t } = useT()
const route = useRoute()
const { money } = await useMoney()
const { dateTime } = useDates()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ tab: Tab, sales: Sale[], barred: 'opened' | 'own' | 'ability' | null, mayChange: boolean }>(() => `/api/bar/tabs/${id.value}`, { key: `bar:tab:${id.value}` })
const writingOff = ref(false)
const raising = ref(false)

const tab = computed(() => data.value?.tab ?? null)
const tone = (s: State) => s === 'settled' ? 'success' as const : s === 'open' || s === 'settling' ? 'warning' as const : 'neutral' as const
const summary = computed(() => {
  const x = tab.value
  if (!x) return []
  return [
    { label: t('bar.screens.tabs.total'), value: money(x.totalMinor) },
    { label: t('bar.screens.tabs.limit'), value: x.limitMinor === null ? t('bar.screens.tabs.no-limit') : money(x.limitMinor) },
    { label: t('bar.screens.tab.opened-by'), value: [x.openedBy, dateTime(x.openedAt)].filter(Boolean).join(', ') },
    { label: t('bar.screens.tabs.kind'), value: [t(`bar.screens.tabs.kinds.${x.kind}`), x.outlet].filter(Boolean).join(', ') },
  ]
})
const actions = computed<DropdownMenuItem[][]>(() => {
  const x = tab.value
  if (!x || !data.value?.mayChange) return []
  return [
    ...(x.kind === 'floating' && x.limitMinor !== null ? [[{ label: t('bar.screens.tab.limit.title'), icon: 'i-lucide-arrow-up-to-line', onSelect: () => { raising.value = true } }]] : []),
    [{ label: t('bar.screens.tab.write-off.title'), icon: 'i-lucide-circle-slash', color: 'error' as const, onSelect: () => { writingOff.value = true } }],
  ]
})
const tabs = computed(() => [{ id: 'sales', label: t('bar.screens.tab.tabs.sales') }, { id: 'payment', label: t('bar.screens.tab.tabs.payment') }])
const payment = computed(() => {
  const x = tab.value!
  if (x.closedEmpty) return t('bar.screens.tab.closed-empty-on', { when: dateTime(x.closedAt!) })
  if (x.state === 'settled') return t('bar.screens.tab.paid-on', { amount: money(x.totalMinor), when: dateTime(x.closedAt!) })
  if (x.state === 'written_off') return t('bar.screens.tab.written-off-on', { when: dateTime(x.closedAt!), reason: x.reason ?? '', amount: money(x.totalMinor) })
  return x.state === 'joined' ? joinedText(x.joinedTo) : t('bar.screens.tab.not-paid')
})
const joinedText = (j: Joined | null) => {
  const name = j?.name ?? t('bar.screens.tabs.no-name')
  if (j?.state === 'settled') return t('bar.screens.tab.joined-paid', { name, when: dateTime(j.closedAt!) })
  if (j?.state === 'written_off') return t('bar.screens.tab.joined-written-off', { name, when: dateTime(j.closedAt!) })
  return t('bar.screens.tab.joined-open', { name })
}
const saleDetail = (s: Sale) => [dateTime(s.at), t('bar.screens.tab.items', { count: s.items }), s.selfServed ? t('bar.screens.tab.self-served') : null, s.state === 'void' ? t('bar.screens.sales.state.void') : null].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="tab && data"
      :title="t('bar.screens.tab.title', { name: tab.name ?? t('bar.screens.tabs.no-name') })"
      :status="tab.closedEmpty ? { label: t('bar.screens.tabs.closed-empty'), tone: 'neutral' } : { label: t(`bar.screens.tabs.states.${tab.state}`), tone: tone(tab.state) }"
      :actions="actions"
      :summary="summary"
      record-type="bar.tab"
      :record-id="tab.id"
      :tabs="tabs"
      :trail="[{ label: t('bar.navigation.tabs.label'), to: '/console/bar/tabs' }]"
      :checklist="false"
    >
      <template #tab-sales>
        <div class="space-y-4">
          <UAlert
            v-if="data.barred === 'opened' || data.barred === 'own'"
            color="neutral"
            variant="subtle"
            icon="i-lucide-info"
            :description="t(`bar.screens.tab.barred.${data.barred}`)"
          />
          <p
            v-if="!data.sales.length"
            class="text-sm text-muted"
          >
            {{ t('bar.screens.tab.sales-empty') }}
          </p>
          <RecordList
            v-else
            flush
            :label="t('bar.screens.tab.tabs.sales')"
          >
            <RecordListItem
              v-for="s in data.sales"
              :key="s.reference"
              :to="`/console/bar/sales/${s.reference}`"
              :name="s.reference"
              :description="saleDetail(s)"
              :muted="s.state === 'void'"
            >
              <span class="text-sm font-medium tabular-nums">{{ money(s.totalMinor) }}</span>
            </RecordListItem>
          </RecordList>
        </div>
      </template>
      <template #tab-payment>
        <p class="text-sm">
          {{ payment }}
        </p>
      </template>
    </PageRecord>
    <BarTabWriteOff
      v-if="tab"
      v-model:open="writingOff"
      :tab-id="tab.id"
      :total-minor="tab.totalMinor"
      @done="refresh()"
    />
    <BarTabLimit
      v-if="tab && tab.limitMinor !== null"
      v-model:open="raising"
      :tab-id="tab.id"
      :total-minor="tab.totalMinor"
      :limit-minor="tab.limitMinor"
      @done="refresh()"
    />
  </DataBoundary>
</template>
