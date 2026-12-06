<!-- Claim (C8, wireframe 2): its figures, what to type into Charities Online, the schedule's rows as
     HMRC will see them, then the one step that moves it on. A second person records submission and payment. -->
<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { ClaimSummary, SmallDonations } from '../../../../../composables/useClaimText'

interface Row { row: number, donationId: string | null, title: string | null, firstName: string | null, lastName: string | null, house: string | null, postcode: string | null, aggregated: boolean, gifts: number, date: string, amountMinor: number }
interface Claim extends ClaimSummary { ratePercent: number, donationsMinor: number, hmrcReference: string | null, submittedOn: string | null, paidOn: string | null, paidMinor: number | null, note: string | null, smallDonations: SmallDonations }
interface Detail { claim: Claim, schedule: { rows: Row[], earliest: string | null, adjustment: { count: number, taxMinor: number } }, hmrcReference: string | null, canSubmit: boolean, secondPersonNeeded: boolean, accounts: { id: string, label: string }[], buildings: { id: string, name: string }[] }

const { t } = useT()
const { day, dayLong } = useDates()
const { money } = useMoneyText()
const { title, badge } = useClaimText()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Detail>(() => `/api/fundraising/claims/${id.value}`, { key: `fundraising:claim:${id.value}` })
const { refusal, busy, run } = useClaimActions(id, refresh)
const c = computed(() => data.value?.claim)
const submitting = ref(false)
const paying = ref(false)
const name = (r: Row) => r.aggregated ? t('fundraising.claim.aggregated', { count: r.gifts }) : [r.title, r.firstName, r.lastName].filter(Boolean).join(' ')
const columns = computed<TableColumn<Row>[]>(() => [
  { accessorKey: 'row', header: '#', meta: figureColumn },
  { id: 'name', header: t('fundraising.claim.donor') },
  { accessorKey: 'house', header: t('fundraising.gift-aid.house') },
  { accessorKey: 'postcode', header: t('fundraising.gift-aid.postcode-label') },
  { id: 'date', header: t('fundraising.claim.date') },
  { id: 'amount', header: t('fundraising.donation.amount'), meta: figureColumn },
])
const forHmrc = computed(() => data.value && c.value
  ? [
      [t('fundraising.claim.charity-reference'), data.value.hmrcReference ?? t('fundraising.claim.not-set')],
      [t('fundraising.claim.earliest'), data.value.schedule.earliest ? dayLong(data.value.schedule.earliest) : t('fundraising.claim.none')],
      [t('fundraising.claim.adjustment'), money(data.value.schedule.adjustment.taxMinor, c.value.currency)],
      ...(c.value.hmrcReference ? [[t('fundraising.claim.hmrc-reference'), `${c.value.hmrcReference} (${dayLong(c.value.submittedOn!)})`]] : []),
      ...(c.value.paidOn ? [[t('fundraising.claim.paid-amount'), `${money(c.value.paidMinor!, c.value.currency)} (${dayLong(c.value.paidOn)})`]] : []),
      ...(c.value.note ? [[t('fundraising.claim.note'), c.value.note]] : []),
    ]
  : [])
</script>

<template>
  <PageFrame
    :title="c ? title(c) : t('fundraising.navigation.claims.label')"
    :trail="[{ label: t('fundraising.navigation.claims.label'), to: '/console/fundraising/gift-aid/claims' }]"
  >
    <template
      v-if="c"
      #status
    >
      <StatusBadge v-bind="badge(c)" />
    </template>
    <template
      v-if="c"
      #primary
    >
      <FundraisingClaimSteps
        :state="c.state"
        :busy="busy"
        :can-submit="!!data?.canSubmit && !data.secondPersonNeeded"
        :schedule="`/api/fundraising/claims/${c.id}/schedule`"
        @run="run"
        @submit="submitting = true"
        @pay="paying = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data && c"
        class="space-y-6"
      >
        <RefusalNotice :refusal="refusal" />
        <UAlert
          v-if="c.state === 'ready' && data.secondPersonNeeded"
          icon="i-lucide-users"
          color="info"
          variant="subtle"
          :title="t('fundraising.claim.second-person')"
        />
        <FactStrip
          :facts="[
            { label: t('fundraising.claim.up-to-label'), value: dayLong(c.upTo), strong: false },
            { label: t('fundraising.claim.rows-label'), value: String(c.lineCount) },
            { label: t('fundraising.claim.donations'), value: money(c.donationsMinor, c.currency) },
            { label: t('fundraising.claim.claimed', { rate: c.ratePercent }), value: money(c.claimedMinor, c.currency), strong: true },
          ]"
        />
        <PageSection
          :title="t('fundraising.claim.for-hmrc')"
          :description="t('fundraising.claim.for-hmrc-help')"
        >
          <FundraisingDetailList :details="forHmrc.map(([label, value]) => ({ label: label!, value: value! }))" />
        </PageSection>
        <FundraisingClaimSmallDonations
          v-if="c.smallDonations.taxYear"
          :small="c.smallDonations"
          :currency="c.currency"
          :buildings="data.buildings"
        />
        <PageSection :title="t('fundraising.claim.schedule')">
          <EmptyState
            v-if="!data.schedule.rows.length"
            icon="i-lucide-list"
            :title="t('fundraising.claim.no-rows-title')"
            :description="t('fundraising.claim.no-rows')"
          />
          <TableOrList
            v-else
            :rows="data.schedule.rows"
            :columns="columns"
            :label="t('fundraising.claim.schedule')"
            :row-key="r => r.row"
            flush
          >
            <template #name-cell="{ row }">
              {{ name(row.original) }}
            </template>
            <template #date-cell="{ row }">
              {{ day(row.original.date) }}
            </template>
            <template #amount-cell="{ row }">
              {{ money(row.original.amountMinor, c.currency) }}
            </template>
            <template #item="{ row }">
              <RecordListItem
                :name="name(row)"
                :description="[day(row.date), row.postcode].filter(Boolean).join(' · ')"
                :to="row.donationId ? `/console/fundraising/donations/${row.donationId}` : undefined"
              >
                <span class="tabular-nums">{{ money(row.amountMinor, c.currency) }}</span>
              </RecordListItem>
            </template>
          </TableOrList>
        </PageSection>
      </div>
    </DataBoundary>
    <template v-if="c && data?.canSubmit">
      <FundraisingClaimSubmitDialog
        v-model:open="submitting"
        :claim-id="c.id"
        @done="refresh()"
      />
      <FundraisingClaimPaidDialog
        v-if="c.state === 'submitted'"
        v-model:open="paying"
        :claim-id="c.id"
        :claimed-minor="c.claimedMinor + c.smallDonations.topupMinor"
        :currency="c.currency"
        :accounts="data.accounts"
        @done="refresh()"
      />
    </template>
  </PageFrame>
</template>
