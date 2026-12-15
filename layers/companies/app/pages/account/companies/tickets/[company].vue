<!-- A company's complimentary tickets (CO-49): the arrangement in a fact strip with the theatre's note,
     the productions on offer with what is left of the allowance, and every ask with Withdraw or Cancel. -->
<script setup lang="ts">
import type { CompTickets } from '../../../../../shared/views'

const { t } = useT()
const route = useRoute()
const dates = useDates()
const companyId = computed(() => String(route.params.company))
const { data, status, error, refresh, facts, refusal, cancel, asked } = await useCompTickets(companyId)
const asking = ref<CompTickets['offers'][number] | null>(null)
const dialogOpen = ref(false)
const ask = (offer: CompTickets['offers'][number]) => {
  asking.value = offer
  dialogOpen.value = true
}
const offerLine = (o: CompTickets['offers'][number]) => [
  t('companies.tickets.left', { count: o.left }),
  o.performances.length > 1 ? dates.range(o.performances[0]!.startsAt, o.performances.at(-1)!.startsAt) : dates.dateTime(o.performances[0]!.startsAt),
].join(' · ')
</script>

<template>
  <PageFrame
    :title="data?.company ?? t('companies.tickets.title')"
    :description="t('companies.tickets.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }, { label: t('companies.navigation.mine.label'), to: '/account/companies' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div
        v-if="data"
        class="space-y-6"
      >
        <RefusalNotice :refusal="refusal" />
        <FactStrip
          :facts="facts"
          framed
        />
        <UAlert
          v-if="data.note"
          :title="t('companies.tickets.note')"
          :description="data.note"
          icon="i-lucide-message-square-text"
          color="neutral"
          variant="subtle"
          class="whitespace-pre-line"
        />
        <PageSection
          :title="t('companies.tickets.on-offer')"
          :description="t('companies.tickets.on-offer-help')"
        >
          <EmptyState
            v-if="!data.issuer"
            icon="i-lucide-ticket-x"
            :title="t('companies.tickets.closed')"
            :description="t('companies.tickets.closed-description')"
          />
          <EmptyState
            v-else-if="!data.offers.length"
            icon="i-lucide-calendar-x"
            :title="t('companies.tickets.nothing-on')"
            :description="t('companies.tickets.nothing-on-description')"
          />
          <RecordList
            v-else
            :label="t('companies.tickets.on-offer')"
            flush
          >
            <RecordListItem
              v-for="o in data.offers"
              :key="o.productionId"
              :name="o.title"
              :description="offerLine(o)"
            >
              <UButton
                :label="t('companies.tickets.ask.button')"
                :aria-label="t('companies.tickets.ask.title', { title: o.title })"
                icon="i-lucide-ticket"
                color="neutral"
                variant="outline"
                size="sm"
                @click="ask(o)"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <CompaniesCompAsks
          :asks="data.asks"
          :issuer="data.issuer"
          cancellable
          @cancel="cancel"
        />
      </div>
    </DataBoundary>
    <CompaniesCompAskDialog
      v-if="asking && data"
      v-model:open="dialogOpen"
      :company-id="companyId"
      :offer="asking"
      :needs-approval="data.needsApproval"
      @asked="asked"
    />
  </PageFrame>
</template>
