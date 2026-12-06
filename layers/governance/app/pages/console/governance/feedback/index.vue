<!-- Feedback (GV-11): the queue of reports from staff screens, new ones first, each with the words,
     who sent it, where from and what had just failed. Moves are in each row's menu (Mark done and
     Dismiss confirm, with an optional note); done and dismissed reports sit below a divider. -->
<script setup lang="ts">
import type { FeedbackRow } from '../../../../../server/feedback'
import type { FeedbackClose } from '../../../../composables/useFeedbackTriage'
import { FEEDBACK_STATES } from '../../../../../shared/governance'
import type { FeedbackState } from '../../../../../shared/governance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const state = useListFilterInAddress('state', 'all')
const query = computed(() => ({ state: (FEEDBACK_STATES as readonly string[]).includes(state.value) ? state.value : undefined }))
const { data, status, error, refresh } = await useAPI<{ reports: FeedbackRow[] }>('/api/governance/feedback', { key: 'governance:feedback', query, watch: [query] })
const forwarding = ref<FeedbackRow | null>(null)
const forwardOpen = computed({ get: () => !!forwarding.value, set: (v) => { if (!v) forwarding.value = null } })
const closing = ref<{ report: FeedbackRow, to: FeedbackClose } | null>(null)
const closeOpen = computed({ get: () => !!closing.value, set: (v) => { if (!v) closing.value = null } })
const askToClose = (report: FeedbackRow, to: FeedbackClose) => {
  closing.value = { report, to }
}
const triage = useFeedbackTriage(refresh, (r) => { forwarding.value = r }, askToClose)
const stateItems = computed(() => [{ value: 'all', label: t('governance.feedback-queue.all') }, ...FEEDBACK_STATES.map(value => ({ value, label: t(`governance.feedback-states.${value}`) }))])
// The name carries the choice shown, so a speech-input user can say what they see (label-content-name-mismatch).
const stateName = computed(() => `${t('governance.feedback-queue.filter-state')}: ${stateItems.value.find(i => i.value === state.value)?.label ?? ''}`)
const CLOSED: FeedbackState[] = ['done', 'dismissed']
const showClosed = ref(false)
// A state chosen shows its reports in one list; with all of them, done and dismissed fold away.
const narrowed = computed(() => state.value !== 'all')
const open = computed(() => (data.value?.reports ?? []).filter(r => narrowed.value || !CLOSED.includes(r.state)))
const closed = computed(() => narrowed.value ? [] : (data.value?.reports ?? []).filter(r => CLOSED.includes(r.state)))
async function forward(report: FeedbackRow, link: string) {
  if (await triage.move(report, 'forwarded', { forwardedRef: link })) forwarding.value = null
}
async function close(report: FeedbackRow, to: FeedbackClose, note: string) {
  if (await triage.move(report, to, { note })) closing.value = null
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
        :title="t(narrowed ? 'governance.feedback-queue.none-found' : 'governance.feedback-queue.none.title')"
        :description="narrowed ? undefined : t('governance.feedback-queue.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="open.length"
          :label="t('governance.navigation.feedback.label')"
        >
          <GovernanceFeedbackRow
            v-for="r in open"
            :key="r.id"
            :report="r"
            :items="triage.items(r)"
            :muted="CLOSED.includes(r.state)"
          />
        </RecordList>
        <p
          v-else
          class="text-sm text-muted"
        >
          {{ t('governance.feedback-queue.none-open') }}
        </p>
        <CollapsibleDivider
          v-if="closed.length"
          v-model:open="showClosed"
          :label="t('governance.feedback-queue.closed-divider')"
          :count="closed.length"
        />
        <RecordList
          v-if="showClosed && closed.length"
          :label="t('governance.feedback-queue.closed-divider')"
        >
          <GovernanceFeedbackRow
            v-for="r in closed"
            :key="r.id"
            :report="r"
            :items="triage.items(r)"
            muted
          />
        </RecordList>
      </div>
    </DataBoundary>
    <GovernanceForwardDialog
      v-model:open="forwardOpen"
      :report="forwarding"
      :busy="triage.busy.value"
      @forward="forward"
    />
    <GovernanceFeedbackCloseDialog
      v-model:open="closeOpen"
      :report="closing?.report ?? null"
      :to="closing?.to ?? 'done'"
      :busy="triage.busy.value"
      @close="close"
    />
  </PageFrame>
</template>
