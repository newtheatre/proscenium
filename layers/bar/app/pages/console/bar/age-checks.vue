<!-- The refusals register (S15): every age check and every refusal, newest first, filtered by day,
     outlet and outcome, with the managers' signatures above. Rows are read only, except that someone
     who signs the register may erase a description of a person refused. The licensing export takes a
     range of days to a CSV file (BAR-44). -->
<script setup lang="ts">
import type { AgeCheckOutcome as Outcome, AgeCheckReview as Review, AgeCheckRow as Row } from '../../../composables/useBarAgeChecks'

interface Register { rows: Row[], reviews: Review[], nextReview: { fromDay: string, toDay: string }, outlets: { id: string, name: string }[], canReview: boolean, canExport: boolean, describing: boolean, ages: { minimum: number, challenge: number } }

const { t } = useT()
const route = useRoute()
const router = useRouter()
const { $api } = useNuxtApp()
const { dateTime, range: dayRange } = useDates()
const { toRefusal } = useRefusal()
const { confirm } = useConfirm()
const toast = useToast()

// Filters live in the address.
const ALL = ALL_VALUES
const param = useAddressFilter()
const range = computed({
  get: () => ({ start: (route.query.from as string | undefined) ?? '', end: (route.query.to as string | undefined) ?? '' }),
  set: (v: { start: string, end: string }) => {
    if (v.start && v.end) void router.replace({ query: { ...route.query, from: v.start, to: v.end } })
  },
})
const outlet = param('outlet')
const outcome = param('outcome')
const query = computed(() => ({
  from: range.value.start || undefined,
  to: range.value.end || undefined,
  outlet: outlet.value === ALL ? undefined : outlet.value,
  outcome: outcome.value === ALL ? undefined : outcome.value,
}))
const { data, status, error, refresh } = await useAPI<Register>('/api/bar/age-checks', { key: 'bar:age-checks', query })

const outcomes: Outcome[] = ['refused', 'id_checked', 'not_needed', 'self_attested']
const { idTypeLabel, outcomeLabel } = useBarAgeCheckWords()
const filtersOn = computed(() => Number(outlet.value !== ALL) + Number(outcome.value !== ALL))
const clearFilters = () => void router.replace({ query: { ...route.query, outlet: undefined, outcome: undefined } })
const outletItems = computed(() => [{ value: ALL, label: t('bar.screens.age-checks.every-outlet') }, ...(data.value?.outlets ?? []).map(o => ({ value: o.id, label: o.name }))])
const outcomeItems = computed(() => [{ value: ALL, label: t('bar.screens.age-checks.every-outcome') }, ...outcomes.map(o => ({ value: o, label: outcomeLabel(o) }))])
const describing = computed(() => !!data.value && (data.value.describing || data.value.rows.some(r => r.description)))
const columns = computed(() => [
  { id: 'at', header: t('bar.screens.age-checks.when') },
  { accessorKey: 'outlet', header: t('bar.screens.age-checks.outlet') },
  { id: 'outcome', header: t('bar.screens.age-checks.outcome-heading') },
  { id: 'idType', header: t('bar.screens.age-checks.id-type') },
  { id: 'reason', header: t('bar.screens.age-checks.reason') },
  { id: 'product', header: t('bar.screens.age-checks.product') },
  { accessorKey: 'by', header: t('bar.screens.age-checks.by') },
  { id: 'sale', header: t('bar.screens.age-checks.sale') },
  ...(describing.value ? [{ id: 'description', header: t('bar.screens.age-checks.description') }] : []),
])

async function erase(row: Row) {
  const ok = await confirm({
    verb: t('bar.screens.age-checks.erase'),
    thing: t('bar.screens.age-checks.erase-thing'),
    consequence: t('bar.screens.age-checks.erase-consequence'),
    button: t('bar.screens.age-checks.erase'),
  })
  if (!ok) return
  try {
    await $api(`/api/bar/age-checks/${row.id}/erase-description` as string, { method: 'POST', body: {} })
    toast.add({ title: t('bar.screens.age-checks.erased'), color: 'success' })
    await refresh()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}

// Signing: opens on the days not yet signed, up to today, which can still be changed.
const signing = ref<{ days: { start: string, end: string }, outlet: string } | null>(null)
function startSigning() {
  const next = data.value?.nextReview
  signing.value = { days: { start: next?.fromDay ?? '', end: next?.toDay ?? '' }, outlet: ALL }
}
const days = (r: Review) => dayRange(r.fromDay, r.toDay)
// The licensing export's days: the register's filter when one is set, else the days a check would cover next.
const exportDays = computed(() => range.value.start ? range.value : { start: data.value?.nextReview.fromDay ?? '', end: data.value?.nextReview.toDay ?? '' })
const exporting = ref(false)
const pageActions = computed(() => [
  ...(data.value?.canReview ? [{ label: t('bar.screens.age-checks.sign'), icon: 'i-lucide-signature', onSelect: startSigning }] : []),
  ...(data.value?.canExport ? [{ label: t('bar.screens.age-checks.export'), icon: 'i-lucide-download', lesser: true, onSelect: () => { exporting.value = true } }] : []),
])
</script>

<template>
  <PageFrame
    :title="t('bar.navigation.age-checks.label')"
    :description="t('bar.screens.age-checks.description-page')"
  >
    <template #primary>
      <PageActions :actions="pageActions" />
    </template>
    <p
      v-if="data"
      class="mb-4 text-sm text-muted"
    >
      {{ t('bar.screens.age-checks.ages', { minimum: data.ages.minimum, challenge: data.ages.challenge }) }}
    </p>
    <div class="mb-6 flex flex-wrap items-end gap-2">
      <UFormField :label="t('bar.screens.age-checks.days-filter')">
        <FieldDateRange v-model="range" />
      </UFormField>
      <FilterPanel
        :count="filtersOn"
        @clear="clearFilters"
      >
        <UFormField :label="t('bar.screens.age-checks.outlet')">
          <USelectMenu
            v-model="outlet"
            :items="outletItems"
            value-key="value"
          />
        </UFormField>
        <UFormField :label="t('bar.screens.age-checks.outcome-heading')">
          <USelect
            v-model="outcome"
            :items="outcomeItems"
          />
        </UFormField>
      </FilterPanel>
    </div>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <PageSection
            v-if="d.reviews.length"
            :title="t('bar.screens.age-checks.signatures')"
          >
            <RecordList
              flush
              :label="t('bar.screens.age-checks.signatures')"
            >
              <RecordListItem
                v-for="r in d.reviews"
                :key="r.id"
                :name="days(r)"
                :description="t('bar.screens.age-checks.signed-by', { name: r.by, when: dateTime(r.at), count: r.refusals, outlet: r.outlet ?? t('bar.screens.age-checks.every-outlet') })"
              />
            </RecordList>
          </PageSection>
          <EmptyState
            v-if="!d.rows.length"
            :title="t('bar.screens.age-checks.empty.title')"
            :description="t('bar.screens.age-checks.empty.description')"
            icon="i-lucide-id-card"
          />
          <!-- On a phone: one row a check, what happened first and the rest under it. -->
          <TableOrList
            v-if="d.rows.length"
            :rows="d.rows"
            :columns="columns"
            :label="t('bar.navigation.age-checks.label')"
          >
            <template #item="{ row: r }">
              <RecordListItem
                :name="[r.reason ?? (r.idType ? idTypeLabel(r.idType) : null), r.scope === 'all' ? t('bar.screens.age-checks.whole-sale') : r.product].filter(Boolean).join(' · ') || outcomeLabel(r.outcome)"
                :description="[dateTime(r.at), r.outlet, r.by, r.sale].filter(Boolean).join(' · ')"
              >
                <BarAgeCheckOutcome :outcome="r.outcome" />
                <template
                  v-if="r.description"
                  #below
                >
                  <div class="flex items-center gap-2 text-sm">
                    <span>{{ r.description }}</span>
                    <IconButton
                      v-if="d.canReview"
                      icon="i-lucide-eraser"
                      :label="t('bar.screens.age-checks.erase')"
                      @click="erase(r)"
                    />
                  </div>
                </template>
              </RecordListItem>
            </template>
            <template #at-cell="{ row }">
              {{ dateTime(row.original.at) }}
            </template>
            <template #outcome-cell="{ row }">
              <BarAgeCheckOutcome :outcome="row.original.outcome" />
            </template>
            <template #idType-cell="{ row }">
              {{ row.original.idType ? idTypeLabel(row.original.idType) : '' }}
            </template>
            <template #reason-cell="{ row }">
              {{ row.original.reason ?? '' }}
            </template>
            <template #product-cell="{ row }">
              <template v-if="row.original.scope === 'all'">
                {{ t('bar.screens.age-checks.whole-sale') }}<span
                  v-if="row.original.product"
                  class="text-muted"
                > · {{ row.original.product }}</span>
              </template>
              <template v-else>
                {{ row.original.product ?? '' }}
              </template>
            </template>
            <template #sale-cell="{ row }">
              <ULink
                v-if="row.original.sale"
                :to="`/console/bar/sales/${row.original.sale}`"
                class="font-medium"
              >
                {{ row.original.sale }}
              </ULink>
              <span
                v-else
                class="text-muted"
              >{{ t('bar.screens.age-checks.no-sale') }}</span>
            </template>
            <template #description-cell="{ row }">
              <div
                v-if="row.original.description"
                class="flex items-center gap-2"
              >
                <span>{{ row.original.description }}</span>
                <IconButton
                  v-if="d.canReview"
                  icon="i-lucide-eraser"
                  :label="t('bar.screens.age-checks.erase')"
                  @click="erase(row.original)"
                />
              </div>
            </template>
          </TableOrList>
        </div>
      </template>
    </DataBoundary>

    <BarAgeCheckSign
      v-if="data"
      v-model:signing="signing"
      :outlets="data.outlets"
      :reviews="data.reviews"
      :refresh="refresh"
    />
    <BarLicensingExport
      v-if="data?.canExport"
      v-model:open="exporting"
      :days="exportDays"
    />
  </PageFrame>
</template>
