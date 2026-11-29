<!-- Feedback (GV-11): the queue of reports from staff screens, new ones first, each with the words,
     who sent it, where from and what had just failed. Moves are in each row's menu. -->
<script setup lang="ts">
import type { FeedbackRow } from '../../../../../server/feedback'
import { FEEDBACK_STATES } from '../../../../../shared/governance'
import type { FeedbackState } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dateTime } = useDates()
const state = ref<FeedbackState | 'all'>('all')
const query = computed(() => ({ state: state.value === 'all' ? undefined : state.value }))
const { data, status, error, refresh } = await useAPI<{ reports: FeedbackRow[] }>('/api/governance/feedback', { key: 'governance:feedback', query, watch: [query] })
const forwarding = ref<FeedbackRow | null>(null)
const forwardOpen = computed({ get: () => !!forwarding.value, set: (v) => { if (!v) forwarding.value = null } })
const triage = useFeedbackTriage(refresh, (r) => { forwarding.value = r })
const stateItems = computed(() => [{ value: 'all', label: t('governance.feedback-queue.all') }, ...FEEDBACK_STATES.map(value => ({ value, label: t(`governance.feedback-states.${value}`) }))])
// The name carries the choice shown, so a speech-input user can say what they see (label-content-name-mismatch).
const stateName = computed(() => `${t('governance.feedback-queue.filter-state')}: ${stateItems.value.find(i => i.value === state.value)?.label ?? ''}`)
const TONES = { new: 'info', acknowledged: 'warning', forwarded: 'warning', done: 'success', dismissed: 'neutral' } as const
const line = (r: FeedbackRow) => [t(`governance.feedback-kinds.${r.kind}`), r.reporter, r.pagePath, dateTime(r.createdAt)].join(' · ')
async function forward(report: FeedbackRow, link: string) {
  if (await triage.move(report, 'forwarded', link)) forwarding.value = null
}
</script>

<template>
  <PageFrame :title="t('governance.navigation.feedback.label')">
    <template #toolbar>
      <USelectMenu
        v-model="state"
        value-key="value"
        :items="stateItems"
        :aria-label="stateName"
        class="min-w-48"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <RefusalNotice :refusal="triage.refusal.value" />
      <EmptyState
        v-if="!data?.reports.length"
        icon="i-lucide-message-square-warning"
        :title="t('governance.feedback-queue.none.title')"
        :description="t('governance.feedback-queue.none.description')"
      />
      <RecordList
        v-else
        :label="t('governance.navigation.feedback.label')"
      >
        <RecordListItem
          v-for="r in data.reports"
          :key="r.id"
          :icon="r.kind === 'bug' ? 'i-lucide-bug' : 'i-lucide-lightbulb'"
          :name="r.body"
          :description="line(r)"
          align="start"
        >
          <StatusBadge
            :tone="TONES[r.state]"
            :label="t(`governance.feedback-states.${r.state}`)"
          />
          <RowActions
            v-if="triage.items(r).length"
            :items="triage.items(r)"
            :label="t('governance.feedback-queue.actions-for', { when: dateTime(r.createdAt) })"
          />
          <template #below>
            <dl class="grid gap-x-4 gap-y-1 text-sm text-muted sm:grid-cols-[auto_1fr]">
              <template v-if="r.recentFailures.length">
                <dt>{{ t('governance.feedback-queue.failures') }}</dt>
                <dd>
                  <ul>
                    <li
                      v-for="(f, i) in r.recentFailures"
                      :key="i"
                    >
                      {{ f.method }} {{ f.path }} {{ f.status }}
                    </li>
                  </ul>
                </dd>
              </template>
              <template v-if="r.forwardedRef">
                <dt>{{ t('governance.feedback-queue.forwarded-to') }}</dt>
                <dd>
                  <ULink
                    :to="r.forwardedRef"
                    target="_blank"
                  >
                    {{ r.forwardedRef }}
                  </ULink>
                </dd>
              </template>
              <template v-if="r.handledBy">
                <dt>{{ t('governance.feedback-queue.handled-by') }}</dt>
                <dd>{{ r.handledBy }}</dd>
              </template>
              <template v-if="r.userAgent">
                <dt>{{ t('governance.feedback-queue.browser') }}</dt>
                <dd class="break-all">
                  {{ r.userAgent }}
                </dd>
              </template>
            </dl>
          </template>
        </RecordListItem>
      </RecordList>
    </DataBoundary>
    <GovernanceForwardDialog
      v-model:open="forwardOpen"
      :report="forwarding"
      :busy="triage.busy.value"
      @forward="forward"
    />
  </PageFrame>
</template>
