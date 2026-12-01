<!-- My bar tab (S18, BAR-27), for bar.tab.hold on the holder's own phone: what I owe against my limit and
     for how long, adding to it at a self-service outlet, and what is on it, newest first. The address
     may name the outlet (?outlet=), which survives sign-in. It is paid at the bar. Beneath, floating tabs
     whose receipt went to one of my verified addresses (BAR-28). -->
<script setup lang="ts">
interface Sale { reference: string, at: number, totalMinor: number, state: string, selfServed: number, items: string | null }
interface Past { id: string, outlet: string | null, state: string, totalMinor: number, openedAt: number, closedAt: number | null }
interface Mine { enabled: boolean, tab: { id: string, state: string, totalMinor: number, limitMinor: number | null, openedAt: number } | null, sales: Sale[], outlets: { id: string, name: string }[], history: Past[] }

const { t } = useT()
const route = useRoute()
const toast = useToast()
const { money } = await useMoney()
const { dateTime, day } = useDates()
// The outlet a printed link names, kept through sign-in; an unknown one is ignored.
const outletParam = computed(() => typeof route.query.outlet === 'string' ? route.query.outlet : undefined)
const { data, status, error, refresh } = await useAPI<Mine>('/api/bar/my-tab', { key: 'bar:my-tab' })

const atLimit = computed(() => {
  const tab = data.value?.tab
  return !!tab && tab.limitMinor !== null && tab.totalMinor >= tab.limitMinor
})
const facts = computed(() => {
  const tab = data.value?.tab
  return [
    { label: t('bar.my-tab.owe'), value: money(tab?.totalMinor ?? 0) },
    { label: t('bar.my-tab.limit'), value: tab?.limitMinor ? money(tab.limitMinor) : t('bar.screens.tabs.no-limit') },
    ...(tab ? [{ label: t('bar.my-tab.since'), value: day(new Date(tab.openedAt).toISOString().slice(0, 10)) }] : []),
  ]
})
async function added(owes: number) {
  toast.add({ title: t('bar.my-tab.added', { total: money(owes) }), color: 'success' })
  await refresh()
}
</script>

<template>
  <PageFrame :title="t('bar.navigation.my-tab.label')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <FactStrip :facts="facts" />
          <p class="text-sm text-muted">
            {{ t('bar.my-tab.how-to-pay') }}
          </p>
          <PageSection :title="t('bar.my-tab.add-title')">
            <UAlert
              v-if="!d.enabled || !d.outlets.length"
              color="neutral"
              variant="subtle"
              icon="i-lucide-info"
              :description="t('bar.my-tab.no-outlet')"
            />
            <UAlert
              v-else-if="atLimit"
              color="warning"
              variant="subtle"
              icon="i-lucide-octagon-alert"
              :description="t('bar.my-tab.at-limit', { limit: money(d.tab!.limitMinor!) })"
            />
            <UAlert
              v-else-if="d.tab?.state === 'settling'"
              color="neutral"
              variant="subtle"
              icon="i-lucide-info"
              :description="t('bar.my-tab.being-paid')"
            />
            <BarSelfServe
              v-else
              :outlets="d.outlets"
              :outlet-id="outletParam"
              @added="added"
            />
          </PageSection>
          <PageSection :title="t('bar.my-tab.on-it')">
            <p
              v-if="!d.sales.length"
              class="text-sm text-muted"
            >
              {{ t('bar.my-tab.nothing') }}
            </p>
            <RecordList
              v-else
              flush
              :label="t('bar.my-tab.on-it')"
            >
              <RecordListItem
                v-for="s in d.sales"
                :key="s.reference"
                :name="s.items ?? s.reference"
                :description="[dateTime(s.at), s.selfServed ? t('bar.screens.tab.self-served') : t('bar.my-tab.served')].join(' · ')"
              >
                <span class="text-sm font-medium tabular-nums">{{ money(s.totalMinor) }}</span>
              </RecordListItem>
            </RecordList>
          </PageSection>
          <PageSection
            v-if="d.history.length"
            :title="t('bar.my-tab.history')"
          >
            <RecordList
              flush
              :label="t('bar.my-tab.history')"
            >
              <RecordListItem
                v-for="h in d.history"
                :key="h.id"
                :name="h.outlet ?? t('bar.navigation.my-tab.label')"
                :description="[dateTime(h.closedAt ?? h.openedAt), t(`bar.screens.tabs.states.${h.state}`)].join(' · ')"
              >
                <span class="text-sm font-medium tabular-nums">{{ money(h.totalMinor) }}</span>
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
