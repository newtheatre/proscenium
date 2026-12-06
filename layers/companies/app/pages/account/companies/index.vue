<!-- Your companies (part 5, CO-08): each engagement of each company the person acts for, one row each
     with what they owe, its company and dates, and its state; oldest deadline first, settled ones
     follow. Complimentary tickets (CO-49) lead. -->
<script setup lang="ts">
import type { MyCompTickets, MyEngagement } from '../../../../shared/views'

const { t } = useT()
const { data, status, error, refresh, toDoWords, datesOf } = await useMyCompanies()
const { stateBadge } = useCompanyWords()
const dates = useDates()
const ticketsLine = (c: MyCompTickets) => [
  t('companies.comps.fact.allowance-value', { count: c.places }),
  c.endsOn ? t('companies.tickets.until', { date: dates.day(c.endsOn) }) : null,
].filter(Boolean).join(' · ')
const owed = (e: MyEngagement) => e.toDo.map(item => toDoWords(item)).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('companies.navigation.mine.label')"
    :description="t('companies.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.engagements.length && !data?.tickets.length"
        icon="i-lucide-building-2"
        :title="t('companies.mine.nothing-yet')"
        :description="t('companies.mine.nothing-yet-description')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <PageSection
          v-if="data.tickets.length"
          :title="t('companies.tickets.title')"
          :description="t('companies.tickets.mine-help')"
        >
          <RecordList
            :label="t('companies.tickets.title')"
          >
            <RecordListItem
              v-for="c in data.tickets"
              :key="c.companyId"
              :to="`/account/companies/tickets/${c.companyId}`"
              icon="i-lucide-ticket"
              :name="c.company"
              :description="ticketsLine(c)"
            />
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.engagements.length"
          :title="t('companies.mine.engagements')"
        >
          <RecordList :label="t('companies.mine.engagements')">
            <RecordListItem
              v-for="e in data.engagements"
              :key="e.id"
              :to="`/account/companies/${e.id}`"
              icon="i-lucide-handshake"
              :name="e.title"
              align="start"
            >
              <template #description>
                <span
                  v-if="e.toDo.length"
                  class="flex items-start gap-1.5 text-highlighted"
                >
                  <UIcon
                    name="i-lucide-circle-alert"
                    class="mt-0.5 size-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  {{ owed(e) }}
                </span>
                <span
                  v-else
                  class="block"
                >{{ t('companies.mine.nothing-to-do') }}</span>
                <span class="block">{{ e.company }} · {{ datesOf(e) }}</span>
              </template>
              <StatusBadge v-bind="stateBadge(e.state)" />
            </RecordListItem>
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
