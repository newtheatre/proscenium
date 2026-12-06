<!-- Grants (screen 27, FR-49, FR-51): reports owed to funders and deadlines coming up at the top, then
     open applications, with finished ones below. Staff only (GR7). -->
<script setup lang="ts">
import { FINISHED_GRANTS, type GrantLine, type ReportDue } from '../../../../composables/useGrantText'

const { t } = useT()
const { day, dateTime } = useDates()
const text = useGrantText()
const { data, status, error, refresh } = await useAPI<{ grants: GrantLine[], reportsDue: ReportDue[], canManage: boolean }>('/api/fundraising/grants', { key: 'fundraising:grants' })
const creating = ref(false)
const current = computed(() => (data.value?.grants ?? []).filter(g => !FINISHED_GRANTS.includes(g.state)))
const past = computed(() => (data.value?.grants ?? []).filter(g => FINISHED_GRANTS.includes(g.state)))
const deadlines = computed(() => current.value.filter(g => g.deadlineAt && ['planned', 'drafting'].includes(g.state)).sort((a, b) => a.deadlineAt! - b.deadlineAt!))
const opened = (id: string) => navigateTo(`/console/fundraising/grants/${id}`)
</script>

<template>
  <PageFrame :title="t('fundraising.navigation.grants.label')">
    <template
      v-if="data?.canManage"
      #primary
    >
      <UButton
        icon="i-lucide-plus"
        :label="t('fundraising.grant.new')"
        @click="creating = true"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.grants.length"
        icon="i-lucide-scroll-text"
        :title="t('fundraising.grants.empty')"
        :description="t('fundraising.grants.empty-help')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <section
          v-if="data.reportsDue.length"
          class="space-y-2"
        >
          <h2 class="text-sm font-semibold">
            {{ t('fundraising.grants.reports-due') }}
          </h2>
          <RecordList :label="t('fundraising.grants.reports-due')">
            <RecordListItem
              v-for="r in data.reportsDue"
              :key="r.reportId"
              :to="`/console/fundraising/grants/${r.grantId}`"
              icon="i-lucide-file-text"
              :name="r.title"
              :description="`${text.kind(r)} · ${t('fundraising.grant.report-due-on', { date: day(r.dueOn) })}`"
            >
              <StatusBadge
                v-if="r.overdue"
                tone="warning"
                :label="t('fundraising.grant.report-overdue')"
              />
            </RecordListItem>
          </RecordList>
        </section>
        <section
          v-if="deadlines.length"
          class="space-y-2"
        >
          <h2 class="text-sm font-semibold">
            {{ t('fundraising.grants.deadlines') }}
          </h2>
          <RecordList :label="t('fundraising.grants.deadlines')">
            <RecordListItem
              v-for="g in deadlines"
              :key="g.id"
              :to="`/console/fundraising/grants/${g.id}`"
              icon="i-lucide-calendar-clock"
              :name="g.title"
              :description="`${g.funderName} · ${dateTime(g.deadlineAt!)}`"
            />
          </RecordList>
        </section>
        <section class="space-y-2">
          <h2
            v-if="data.reportsDue.length || deadlines.length"
            class="text-sm font-semibold"
          >
            {{ t('fundraising.grants.applications') }}
          </h2>
          <RecordList :label="t('fundraising.navigation.grants.label')">
            <RecordListItem
              v-for="g in current"
              :key="g.id"
              :to="`/console/fundraising/grants/${g.id}`"
              icon="i-lucide-scroll-text"
              :name="g.title"
              :description="text.describe(g)"
            >
              <StatusBadge
                :tone="text.state(g).tone"
                :label="text.state(g).label"
              />
            </RecordListItem>
          </RecordList>
        </section>
        <CollapsibleDivider
          :label="t('fundraising.grants.past')"
          :count="past.length"
        >
          <RecordList :label="t('fundraising.grants.past')">
            <RecordListItem
              v-for="g in past"
              :key="g.id"
              :to="`/console/fundraising/grants/${g.id}`"
              icon="i-lucide-archive"
              :name="g.title"
              :description="text.describe(g)"
              muted
            >
              <StatusBadge
                :tone="text.state(g).tone"
                :label="text.state(g).label"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FundraisingGrantDialog
      :grant="creating ? null : undefined"
      @close="creating = false"
      @saved="opened"
    />
  </PageFrame>
</template>
